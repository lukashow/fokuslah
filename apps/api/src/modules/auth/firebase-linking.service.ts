import { compare } from 'bcrypt';
import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { z } from 'zod';
import { AUTH_FIREBASE_REAUTH_SECONDS } from '@fokuslah/shared';
import {
  FirebaseApprovedMethodsSchema,
  FirebaseLinkMethodSchema,
  type FirebaseApprovedMethods,
  type FirebaseLinkCompleteInput,
  type FirebaseLinkStartInput,
} from '@fokuslah/schemas';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { isUniqueViolation } from '../../infrastructure/database/unique-violation';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { AuthRepository, type AuthSessionRow, type UserRow } from './auth.repository';
import { generateToken, hashToken } from './auth-token.service';
import { FirebaseBroker, approvedFirebaseIdentity, type FirebaseIdentity } from './firebase-broker';

const attemptSchema = z.strictObject({
  target: FirebaseLinkMethodSchema,
  uid: z.string().nullable(),
  email: z.email(),
  issuedAt: z.number().int(),
  legacyVersion: z.string().optional(),
});
type Owner = { id: string; authSessionId: string };

@Injectable()
export class FirebaseLinkingService {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly repository: AuthRepository,
    private readonly broker: FirebaseBroker,
    private readonly clock: Clock,
  ) {}

  async methods(owner: Owner) {
    const found = await this.repository.withFirebaseLinkOwner(
      owner.id,
      owner.authSessionId,
      () => this.clock.now(),
      (user, _persist, session) => ({ user, session }),
    );
    if (!found) throw new AppException('AUTH_INVALID_CREDENTIALS');
    const { user, session } = found;
    const methods = Object.keys(user.firebaseApprovedMethods ?? {}).map((value) =>
      FirebaseLinkMethodSchema.parse(value),
    );
    return {
      legacyPassword: user.passwordHash !== null,
      firebaseIdentity: user.firebaseUid !== null,
      methods,
      currentMethod:
        session.verifiedFirebaseMethod ??
        (session.legacyPasswordVerifiedAt && user.passwordHash ? ('password' as const) : undefined),
      ...(this.canUseSession(user, session) ? { canUseSessionProof: true as const } : {}),
    };
  }

  async start(owner: Owner, input: FirebaseLinkStartInput) {
    const initial = await this.repository.withFirebaseLinkOwner(
      owner.id,
      owner.authSessionId,
      () => this.clock.now(),
      (row) => row,
    );
    if (!initial) throw new AppException('AUTH_INVALID_CREDENTIALS');
    if (
      initial.firebaseApprovedMethods?.[input.method] ||
      (input.method === 'password' && initial.passwordHash !== null)
    )
      throw new AppException('AUTH_LINK_CONFLICT');

    let originalFirebase: FirebaseIdentity | undefined;
    let baseline: FirebaseApprovedMethods | undefined;
    if (input.original.kind === 'LEGACY') {
      if (initial.firebaseUid) throw new AppException('AUTH_LINK_CONFLICT');
      if (
        !initial.passwordHash ||
        !(await compare(input.original.password, initial.passwordHash).catch(() => false))
      )
        throw new AppException('AUTH_INVALID_CREDENTIALS');
    } else if (input.original.kind === 'FIREBASE') {
      originalFirebase = await this.broker.verifyLink(
        input.original.idToken,
        input.original.githubAccessToken,
      );
      if (
        originalFirebase.uid !== initial.firebaseUid ||
        originalFirebase.email !== initial.email ||
        originalFirebase.method === input.method ||
        !this.fresh(originalFirebase, this.clock.now())
      )
        throw new AppException('AUTH_INVALID_CREDENTIALS');
      if (initial.firebaseApprovedMethods !== null) {
        if (!approvedFirebaseIdentity(initial.firebaseApprovedMethods, originalFirebase))
          throw new AppException('AUTH_INVALID_CREDENTIALS');
      } else {
        // Never adopt an unproven second method for a previously unmanaged UID.
        baseline = await this.broker.originalMethodBaseline(originalFirebase);
      }
    }

    const issued = this.clock.now();
    const prepared = await this.repository.withFirebaseLinkOwner(
      owner.id,
      owner.authSessionId,
      () => this.clock.now(),
      async (row, persist, session) => {
        if (
          (input.original.kind === 'SESSION' && !this.canUseSession(row, session)) ||
          row.email !== initial.email ||
          row.firebaseUid !== initial.firebaseUid ||
          row.firebaseApprovedMethods?.[input.method] ||
          (input.method === 'password' && row.passwordHash !== null)
        )
          return undefined;
        if (originalFirebase) {
          if (
            !this.fresh(originalFirebase, this.clock.now()) ||
            (row.firebaseApprovedMethods !== null &&
              !approvedFirebaseIdentity(row.firebaseApprovedMethods, originalFirebase))
          )
            return undefined;
          if (row.firebaseApprovedMethods === null && baseline && row.firebaseUid)
            await persist(row.firebaseUid, baseline);
        } else if (row.passwordHash !== initial.passwordHash || row.firebaseUid !== null) {
          return undefined;
        }
        return {
          target: input.method,
          uid: row.firebaseUid,
          email: row.email,
          issuedAt: Math.floor(issued.getTime() / 1000),
          ...(!originalFirebase && row.passwordHash
            ? { legacyVersion: hashToken(row.passwordHash) }
            : {}),
        };
      },
    );
    if (!prepared) throw new AppException('AUTH_INVALID_CREDENTIALS');
    const attempt = generateToken();
    await this.redis.set(
      this.key(owner, attempt),
      JSON.stringify(prepared),
      'EX',
      AUTH_FIREBASE_REAUTH_SECONDS,
    );
    return { attempt };
  }

  async complete(owner: Owner, input: FirebaseLinkCompleteInput) {
    const key = this.key(owner, input.attempt);
    const raw = await this.redis.get(key);
    if (!raw) throw new AppException('AUTH_TOKEN_INVALID');
    const expected = attemptSchema.parse(JSON.parse(raw));
    const identity = await this.broker.verifyLink(input.idToken, input.githubAccessToken);
    const { method, subject } = identity;
    if (
      !method ||
      !subject ||
      method !== expected.target ||
      identity.email !== expected.email ||
      (expected.uid !== null && expected.uid !== identity.uid) ||
      identity.authenticatedAt < expected.issuedAt ||
      !this.fresh(identity, this.clock.now())
    )
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    // Claim this exact owner/session-bound attempt once, after provider verification.
    if ((await this.redis.getdel(key)) !== raw) throw new AppException('AUTH_TOKEN_INVALID');
    const now = this.clock.now();
    if (Math.floor(now.getTime() / 1000) - expected.issuedAt >= AUTH_FIREBASE_REAUTH_SECONDS)
      throw new AppException('AUTH_TOKEN_INVALID');

    try {
      const result = await this.repository.withFirebaseLinkOwner(
        owner.id,
        owner.authSessionId,
        () => this.clock.now(),
        async (row, persist) => {
          if (
            Math.floor(this.clock.now().getTime() / 1000) - expected.issuedAt >=
            AUTH_FIREBASE_REAUTH_SECONDS
          )
            throw new AppException('AUTH_TOKEN_INVALID');
          if (
            row.email !== expected.email ||
            (row.firebaseUid !== expected.uid && row.firebaseUid !== identity.uid) ||
            (row.firebaseUid !== null && row.firebaseApprovedMethods === null) ||
            (expected.legacyVersion !== undefined &&
              (!row.passwordHash || hashToken(row.passwordHash) !== expected.legacyVersion)) ||
            (expected.uid === null && !row.passwordHash) ||
            (method === 'password' && row.passwordHash !== null)
          )
            return undefined;
          const approved = FirebaseApprovedMethodsSchema.parse(row.firebaseApprovedMethods ?? {});
          const saved = approved[method];
          if (saved !== undefined) return saved === subject ? true : undefined;
          await persist(identity.uid, { ...approved, [method]: subject }, true);
          return true;
        },
      );
      if (!result) throw new AppException('AUTH_LINK_CONFLICT');
    } catch (error) {
      if (isUniqueViolation(error, 'users_firebase_uid_uq'))
        throw new AppException('AUTH_LINK_CONFLICT');
      throw error;
    }
  }

  private canUseSession(
    user: UserRow,
    session: Pick<AuthSessionRow, 'legacyPasswordVerifiedAt' | 'legacyPasswordProofVersion'>,
  ) {
    if (user.firebaseUid || !user.passwordHash || !session.legacyPasswordVerifiedAt) return false;
    const age = this.clock.now().getTime() - session.legacyPasswordVerifiedAt.getTime();
    return (
      age >= 0 &&
      age < AUTH_FIREBASE_REAUTH_SECONDS * 1000 &&
      session.legacyPasswordProofVersion === hashToken(user.passwordHash)
    );
  }

  private fresh(identity: FirebaseIdentity, now: Date) {
    const age = Math.floor(now.getTime() / 1000) - identity.authenticatedAt;
    return Number.isFinite(age) && age >= 0 && age < AUTH_FIREBASE_REAUTH_SECONDS;
  }

  private key(owner: Owner, attempt: string) {
    return (
      'fokuslah:firebase:link:' +
      hashToken(JSON.stringify([owner.id, owner.authSessionId, attempt]))
    );
  }
}
