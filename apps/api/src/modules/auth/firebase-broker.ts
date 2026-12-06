import { Inject, Injectable, Module } from '@nestjs/common';
import { cert, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import type Redis from 'ioredis';
import { z } from 'zod';
import { AUTH_FIREBASE_REAUTH_SECONDS, hasUsableGitHubEmail } from '@fokuslah/shared';
import {
  FirebaseApprovedMethodsSchema,
  FirebaseLinkMethodSchema,
  type FirebaseApprovedMethods,
  type FirebaseLinkMethod,
} from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS, RedisModule } from '../../infrastructure/redis/redis.module';
import { generateToken, hashToken } from './auth-token.service';
import { confirmGitHubEmail } from './github-email-proof';

const credentials = z.object({
  project_id: z.string(),
  client_email: z.email(),
  private_key: z.string().min(1),
});
const providerError = z.object({ code: z.string() });

export type FirebaseIdentity = {
  uid: string;
  email: string;
  authenticatedAt: number;
  method?: FirebaseLinkMethod;
  subject?: string;
};

export function approvedFirebaseIdentity(
  methods: FirebaseApprovedMethods,
  identity: FirebaseIdentity,
) {
  const approved = FirebaseApprovedMethodsSchema.safeParse(methods);
  return (
    approved.success &&
    identity.method !== undefined &&
    identity.subject !== undefined &&
    approved.data[identity.method] === identity.subject
  );
}

@Injectable()
export class FirebaseBroker {
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}

  private admin(): Auth {
    const project = this.env.FIREBASE_AUTH_PROJECT_ID;
    const encoded = this.env.FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64;
    const emulator = this.env.FIREBASE_AUTH_EMULATOR_HOST;
    if (
      !project ||
      (!encoded && !emulator) ||
      emulator !== process.env.FIREBASE_AUTH_EMULATOR_HOST ||
      (emulator !== undefined &&
        (this.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'production'))
    )
      throw new AppException('FEATURE_DISABLED');
    const name = (emulator ? 'fokuslah-web-auth-emulator-' : 'fokuslah-web-auth-') + project;
    const existing = getApps().find((app) => app.name === name);
    if (existing) return getAuth(existing);
    try {
      if (emulator) return getAuth(initializeApp({ projectId: project }, name));
      if (!encoded) throw new AppException('FEATURE_DISABLED');
      const input: unknown = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
      const data = credentials.parse(input);
      if (data.project_id !== project) throw new Error('Wrong project');
      const account: ServiceAccount = {
        projectId: project,
        clientEmail: data.client_email,
        privateKey: data.private_key,
      };
      return getAuth(initializeApp({ credential: cert(account), projectId: project }, name));
    } catch {
      // Cloud credential errors are intentionally not forwarded or logged.
      throw new AppException('FEATURE_DISABLED');
    }
  }

  async verify(
    idToken: string,
    githubAccessToken?: string,
    linking = false,
  ): Promise<FirebaseIdentity> {
    if (!this.env.FEATURE_FIREBASE_AUTH) throw new AppException('FEATURE_DISABLED');
    const admin = this.admin();
    const claims = await admin.verifyIdToken(idToken, true).catch(() => {
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    });
    const parsedMethod = FirebaseLinkMethodSchema.safeParse(claims.firebase.sign_in_provider);
    if (!parsedMethod.success) throw new AppException('AUTH_INVALID_CREDENTIALS');
    const method = parsedMethod.data;
    const email = z.email().max(254).safeParse(claims.email?.trim().toLowerCase());
    if (!email.success) throw new AppException('AUTH_EMAIL_NOT_VERIFIED');
    if (claims.firebase.sign_in_provider === 'github.com' && !hasUsableGitHubEmail(email.data))
      throw new AppException('AUTH_EMAIL_NOT_VERIFIED');
    const githubEmailConfirmed =
      (linking || claims.email_verified !== true) &&
      this.env.FIREBASE_AUTH_EMULATOR_HOST === undefined &&
      this.env.FEATURE_FIREBASE_GITHUB_EMAIL_PROOF &&
      claims.firebase.sign_in_provider === 'github.com' &&
      (await confirmGitHubEmail(
        githubAccessToken,
        claims.firebase.identities?.['github.com'],
        email.data,
      ));
    if (
      (claims.email_verified !== true && !githubEmailConfirmed) ||
      (linking &&
        method === 'github.com' &&
        !this.env.FIREBASE_AUTH_EMULATOR_HOST &&
        !githubEmailConfirmed)
    )
      throw new AppException('AUTH_EMAIL_NOT_VERIFIED');
    const parsedSubject = z
      .tuple([z.string().min(1).max(256)])
      .safeParse(claims.firebase.identities?.[method]);
    const subject =
      method === 'password'
        ? claims.uid
        : parsedSubject.success
          ? parsedSubject.data[0]
          : undefined;
    if (linking) {
      if (!subject) throw new AppException('AUTH_INVALID_CREDENTIALS');
      const record = await admin.getUser(claims.uid).catch(() => {
        throw new AppException('AUTH_INVALID_CREDENTIALS');
      });
      if (
        record.disabled ||
        record.email?.trim().toLowerCase() !== email.data ||
        !record.providerData.some(
          (provider) =>
            provider.providerId === method &&
            (method === 'password' ||
              (provider.uid === subject &&
                (provider.email?.trim().toLowerCase() === email.data ||
                  (method === 'github.com' && githubEmailConfirmed)))),
        )
      )
        throw new AppException('AUTH_INVALID_CREDENTIALS');
    }
    return {
      uid: claims.uid,
      email: email.data,
      authenticatedAt: claims.auth_time,
      ...(subject !== undefined ? { method, subject } : {}),
    };
  }

  verifyLink(idToken: string, githubAccessToken?: string) {
    return this.verify(idToken, githubAccessToken, true);
  }

  /** First-time password attachment against the isolated Auth Emulator only.
   * UserRecord.passwordHash is not an authoritative absence check. */
  async attachMailboxPassword(input: {
    uid: string;
    email: string;
    issuedAt: Date;
    password: string;
  }): Promise<boolean> {
    const host = this.env.FIREBASE_AUTH_EMULATOR_HOST;
    const project = this.env.FIREBASE_AUTH_PROJECT_ID;
    if (
      !this.env.FEATURE_FIREBASE_AUTH ||
      !this.env.FEATURE_FIREBASE_MAILBOX_LINKING ||
      this.env.NODE_ENV === 'production' ||
      !host ||
      !project?.startsWith('demo-')
    )
      throw new AppException('FEATURE_DISABLED');
    const admin = this.admin();
    const snapshot = z.object({
      users: z.tuple([
        z.object({
          localId: z.string(),
          email: z.string(),
          emailVerified: z.boolean(),
          disabled: z.boolean().optional(),
          validSince: z.string().regex(/^\d+$/).optional(),
          passwordHash: z.string().optional(),
          passwordUpdatedAt: z.number().optional(),
          providerUserInfo: z.array(z.object({ providerId: z.string() })).optional(),
        }),
      ]),
    });
    const lookup = async () => {
      const response = await fetch(
        `http://${host}/identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`,
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(3000),
          headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
          body: JSON.stringify({ localId: [input.uid] }),
        },
      );
      if (!response.ok) throw new AppException('INTERNAL_ERROR');
      return snapshot.parse(await response.json()).users[0];
    };
    const matches = (record: Awaited<ReturnType<typeof lookup>>) =>
      record.localId === input.uid &&
      record.email.trim().toLowerCase() === input.email &&
      record.emailVerified &&
      !record.disabled;
    const hasPassword = (record: Awaited<ReturnType<typeof lookup>>) =>
      record.passwordHash !== undefined ||
      record.passwordUpdatedAt !== undefined ||
      record.providerUserInfo?.some((provider) => provider.providerId === 'password') === true;
    try {
      const before = await lookup();
      if (
        !matches(before) ||
        hasPassword(before) ||
        Number(before.validSince ?? 0) * 1000 > input.issuedAt.getTime()
      )
        return false;
      await admin.updateUser(input.uid, { password: input.password });
      const after = await lookup();
      return matches(after) && hasPassword(after);
    } catch {
      throw new AppException('INTERNAL_ERROR');
    }
  }

  /** Internal mailbox completion only. The caller must hold the owner row lock
   * and obtain the subject from fresh, verified provider proof, not the request. */
  async attachMailboxSocial(input: {
    uid: string;
    email: string;
    method: 'google.com' | 'github.com';
    subject: string;
    issuedAt: Date;
  }): Promise<boolean> {
    if (!this.env.FEATURE_FIREBASE_AUTH || !this.env.FEATURE_FIREBASE_MAILBOX_LINKING)
      throw new AppException('FEATURE_DISABLED');
    const admin = this.admin();
    const eligible = (record: Awaited<ReturnType<Auth['getUser']>>) => {
      const validSince = record.tokensValidAfterTime ? Date.parse(record.tokensValidAfterTime) : 0;
      return (
        record.uid === input.uid &&
        !record.disabled &&
        record.emailVerified &&
        record.email?.trim().toLowerCase() === input.email &&
        Number.isFinite(validSince) &&
        validSince <= input.issuedAt.getTime()
      );
    };
    const matched = (record: Awaited<ReturnType<Auth['getUser']>>) =>
      record.providerData.some((p) => p.providerId === input.method && p.uid === input.subject);
    const owner = await admin.getUser(input.uid);
    if (!eligible(owner)) return false;
    const existing = await admin
      .getUserByProviderUid(input.method, input.subject)
      .catch((error: unknown) => {
        const code = providerError.safeParse(error);
        if (code.success && code.data.code === 'auth/user-not-found') return undefined;
        throw new AppException('INTERNAL_ERROR');
      });
    if (existing) return eligible(existing) && matched(existing);
    if (owner.providerData.some((p) => p.providerId === input.method)) return false;
    const updated = await admin
      .updateUser(input.uid, {
        providerToLink: { providerId: input.method, uid: input.subject, email: input.email },
      })
      .catch(() => {
        throw new AppException('INTERNAL_ERROR');
      });
    return eligible(updated) && matched(updated);
  }

  async originalMethodBaseline(identity: FirebaseIdentity): Promise<FirebaseApprovedMethods> {
    const record = await this.admin()
      .getUser(identity.uid)
      .catch(() => {
        throw new AppException('AUTH_INVALID_CREDENTIALS');
      });
    const method = identity.method;
    if (
      record.disabled ||
      !method ||
      !identity.subject ||
      record.email?.trim().toLowerCase() !== identity.email ||
      record.providerData.length !== 1 ||
      record.providerData[0]?.providerId !== method ||
      (method !== 'password' && record.providerData[0].uid !== identity.subject)
    )
      throw new AppException('AUTH_LINK_CONFLICT');
    return { [method]: identity.subject };
  }

  async issueDeletionProof(
    identity: FirebaseIdentity,
    uid: string,
    owner: string,
    session: string,
  ) {
    const now = Math.floor(this.clock.now().getTime() / 1000);
    const age = now - identity.authenticatedAt;
    if (
      identity.uid !== uid ||
      !Number.isFinite(age) ||
      age < 0 ||
      age >= AUTH_FIREBASE_REAUTH_SECONDS
    )
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    const proof = generateToken();
    await this.redis.set(
      this.proofKey(proof, owner, session),
      '1',
      'EX',
      AUTH_FIREBASE_REAUTH_SECONDS - age,
    );
    return proof;
  }

  async consumeDeletionProof(proof: string, owner: string, session: string) {
    if (!this.env.FEATURE_FIREBASE_AUTH) throw new AppException('FEATURE_DISABLED');
    return (await this.redis.getdel(this.proofKey(proof, owner, session))) === '1';
  }

  private proofKey(proof: string, owner: string, session: string) {
    return 'fokuslah:firebase:deletion:' + hashToken(JSON.stringify([owner, session, proof]));
  }

  async identityStillCurrent(uid: string, authenticatedAt: Date): Promise<boolean> {
    try {
      const user = await this.admin().getUser(uid);
      if (user.disabled) return false;
      // Firebase omits this field when it has not recorded a revocation boundary.
      if (!user.tokensValidAfterTime) return true;
      const validSince = Date.parse(user.tokensValidAfterTime);
      return Number.isFinite(validSince) && +authenticatedAt >= validSince;
    } catch (error) {
      const code = providerError.safeParse(error);
      if (code.success && code.data.code === 'auth/user-not-found') return false;
      // An unavailable provider is not evidence of revocation. Do not rotate or revoke.
      throw new AppException('INTERNAL_ERROR');
    }
  }

  async mailboxIdentityStillCurrent(identity: Required<FirebaseIdentity>): Promise<boolean> {
    const record = await this.admin()
      .getUser(identity.uid)
      .catch(() => undefined);
    if (
      !record ||
      record.disabled ||
      !record.emailVerified ||
      record.email?.trim().toLowerCase() !== identity.email
    )
      return false;
    if (record.tokensValidAfterTime) {
      const revokedBefore = Date.parse(record.tokensValidAfterTime);
      if (!Number.isFinite(revokedBefore) || identity.authenticatedAt * 1000 < revokedBefore)
        return false;
    }
    return record.providerData.some(
      (provider) =>
        provider.providerId === identity.method &&
        (identity.method === 'password'
          ? identity.subject === identity.uid
          : provider.uid === identity.subject),
    );
  }

  async mailboxEmailStillCurrent(uid: string, email: string, issuedAt: Date): Promise<boolean> {
    const record = await this.admin()
      .getUser(uid)
      .catch(() => undefined);
    if (
      !record ||
      record.disabled ||
      !record.emailVerified ||
      record.email?.trim().toLowerCase() !== email
    )
      return false;
    const revokedBefore = record.tokensValidAfterTime ? Date.parse(record.tokensValidAfterTime) : 0;
    return Number.isFinite(revokedBefore) && +issuedAt >= revokedBefore;
  }

  async deleteIdentity(uid: string): Promise<void> {
    // Already scheduled deletion must be honored even if new sign-ins are switched off.
    try {
      await this.admin().deleteUser(uid);
    } catch (error) {
      const result = providerError.safeParse(error);
      if (!result.success || result.data.code !== 'auth/user-not-found') throw error;
    }
  }
}

@Module({ imports: [RedisModule], providers: [Clock, FirebaseBroker], exports: [FirebaseBroker] })
// eslint-disable-next-line @typescript-eslint/no-extraneous-class -- Nest uses this module class as its DI boundary.
export class FirebaseBrokerModule {}
