import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { compare, hash } from 'bcrypt';
import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import {
  AUTH_BCRYPT_COST,
  AUTH_REFRESH_REUSE_GRACE_SECONDS,
  AUTH_REFRESH_TOKEN_TTL_DAYS,
  AUTH_RESEND_COOLDOWN_SECONDS,
  AUTH_RESEND_DAILY_MAX,
  AUTH_RESET_TOKEN_MINUTES,
  AUTH_VERIFY_TOKEN_TTL_HOURS,
  EXTENSION_LOGIN_TOKEN_ALPHABET,
  EXTENSION_LOGIN_TOKEN_LENGTH,
  EXTENSION_LOGIN_TOKEN_TTL_SECONDS,
  FOCUS_AIMS,
  TERMS_VERSION,
  type AuthClientType,
  type Locale,
} from '@fokuslah/shared';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { isUniqueViolation } from '../../infrastructure/database/unique-violation';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { FirebaseBroker, approvedFirebaseIdentity, type FirebaseIdentity } from './firebase-broker';
import type { MailboxContinuation } from './mailbox-continuation';
import { canUseEmailSignIn, type EmailSignInProof } from './email-sign-in.service';
import {
  AuthResultSchema,
  type AuthHandoffExchangeInput,
  type AuthHandoffIssueInput,
  type AuthHandoffIssueResult,
  type ExtensionLoginTokenResponse,
  type FirebaseExchangeInput,
  type Me,
} from '@fokuslah/schemas';
import type { z } from 'zod';

/** The pre-serialization shape: isoDateTime fields are still Dates. */
type AuthResultBody = z.input<typeof AuthResultSchema>;
import {
  generateToken,
  hashIp,
  hashToken,
  AuthTokenService,
  type IssuedTokens,
} from './auth-token.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthRepository, type AuthSessionRow, type UserRow } from './auth.repository';
import { nextStepOf } from '../users/users.rules';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';

export interface ClientContext {
  clientType: AuthClientType;
  ip?: string;
  userAgent?: string;
  firstPartyCookie?: boolean;
}

export interface SessionCookies {
  refreshToken: string;
  expiresAt: Date;
}

const dayMs = 24 * 60 * 60 * 1000;
const AUTH_HANDOFF_TTL_SECONDS = 120;
const pendingDisplayName = 'Fokuslah member';
const CONSUME_EXTENSION_TOKEN_LUA = `
local val = redis.call('GET', KEYS[1])
if not val then return nil end
local sep = string.find(val, '|', 1, true)
local stored = sep and string.sub(val, 1, sep - 1) or val
if stored == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return val
end
return nil
`;

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly tokens: AuthTokenService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly firebase: FirebaseBroker,
  ) {}

  // FR-AUTH-01/02: registration
  async register(
    input: {
      email: string;
      displayName: string;
      password: string;
      termsVersion: string;
      timezone: string;
      locale?: Locale;
    },
    client: ClientContext,
  ): Promise<AuthResultBody & SessionCookies> {
    // A well-formed but stale version is a domain error so clients can branch
    // to the updated-terms flow (error catalog: AUTH_TERMS_OUTDATED).
    if (client.clientType === 'WEB' && this.env.FEATURE_FIREBASE_AUTH)
      throw new AppException('FEATURE_DISABLED');
    if (input.termsVersion !== TERMS_VERSION) {
      throw new AppException('AUTH_TERMS_OUTDATED');
    }
    const existing = await this.repository.findUserByEmail(input.email);
    if (existing) throw new AppException('AUTH_EMAIL_TAKEN');
    const passwordHash = await hash(input.password, this.env.BCRYPT_COST ?? AUTH_BCRYPT_COST);
    let user: UserRow;
    try {
      user = await this.repository.createUser({
        email: input.email,
        passwordHash,
        displayName: input.displayName,
        timezone: input.timezone,
        locale: input.locale,
        termsVersion: TERMS_VERSION,
        termsAcceptedAt: this.clock.now(),
      });
    } catch (error) {
      // Two concurrent registrations can both pass the pre-check (FR-AUTH-02);
      // the users_email_uq index is the real arbiter.
      if (isUniqueViolation(error, 'users_email_uq')) throw new AppException('AUTH_EMAIL_TAKEN');
      throw error;
    }
    await this.repository.insertAudit({
      userId: user.id,
      actorRole: 'USER',
      action: 'AUTH_REGISTERED',
      entity: 'USER',
      entityId: user.id,
      ipHash: hashIp(client.ip),
    });
    await this.issueVerificationEmail(user);
    return this.startSession(user, client);
  }

  async exchangeFirebase(
    identity: FirebaseIdentity,
    input: FirebaseExchangeInput,
    client: ClientContext,
  ) {
    let user = await this.repository.findUserByFirebaseUid(identity.uid);
    if (user?.status === 'PENDING_VERIFICATION') throw new AppException('AUTH_EMAIL_NOT_VERIFIED');
    if (!identity.method || !identity.subject) throw new AppException('AUTH_INVALID_CREDENTIALS');
    if (user && !user.firebaseApprovedMethods) {
      if (!user.emailVerifiedAt || user.email !== identity.email)
        throw new AppException('AUTH_INVALID_CREDENTIALS');
      // A historical UID is not approval for every method attached upstream.
      // Bootstrap only from the sole verified upstream provider, never a multi-provider record.
      const baseline = await this.firebase
        .originalMethodBaseline(identity)
        .catch((error: unknown) => {
          if (error instanceof AppException && error.code === 'AUTH_LINK_CONFLICT')
            throw new AppException('AUTH_INVALID_CREDENTIALS');
          throw error;
        });
      if (!approvedFirebaseIdentity(baseline, identity))
        throw new AppException('AUTH_INVALID_CREDENTIALS');
      const enrolled = await this.repository.enrollFirebaseApprovedMethods(
        user.id,
        identity.uid,
        identity.email,
        baseline,
        this.clock.now(),
      );
      const current = enrolled ?? (await this.repository.findUserByFirebaseUid(identity.uid));
      if (current?.id !== user.id || !current.firebaseApprovedMethods)
        throw new AppException('AUTH_INVALID_CREDENTIALS');
      user = current;
    }
    if (
      user &&
      (!user.firebaseApprovedMethods ||
        !approvedFirebaseIdentity(user.firebaseApprovedMethods, identity))
    )
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    if (!user) {
      if (await this.repository.findUserByEmail(identity.email))
        throw new AppException('AUTH_EMAIL_TAKEN');
      if (input.intent !== 'SIGNUP') throw new AppException('AUTH_FIREBASE_SIGNUP_REQUIRED');
      if (input.termsVersion !== TERMS_VERSION) throw new AppException('AUTH_TERMS_OUTDATED');
      // An exchange verified just before final purge must not recreate the deleted user.
      if (
        !(await this.firebase.identityStillCurrent(
          identity.uid,
          new Date(identity.authenticatedAt * 1000),
        ))
      )
        throw new AppException('AUTH_INVALID_CREDENTIALS');
      try {
        user = await this.repository.createUser({
          firebaseUid: identity.uid,
          firebaseApprovedMethods: { [identity.method]: identity.subject },
          email: identity.email,
          passwordHash: null,
          displayName: input.displayName ?? pendingDisplayName,
          displayNameRequired: input.displayName === undefined,
          timezone: input.timezone ?? 'Asia/Kuala_Lumpur',
          locale: input.locale,
          termsVersion: TERMS_VERSION,
          termsAcceptedAt: this.clock.now(),
        });
      } catch (error) {
        if (
          !isUniqueViolation(error, 'users_email_uq') &&
          !isUniqueViolation(error, 'users_firebase_uid_uq')
        )
          throw error;
        user = await this.repository.findUserByFirebaseUid(identity.uid);
        if (!user) throw new AppException('AUTH_EMAIL_TAKEN');
        if (
          !user.firebaseApprovedMethods ||
          !approvedFirebaseIdentity(user.firebaseApprovedMethods, identity)
        )
          throw new AppException('AUTH_INVALID_CREDENTIALS');
      }
      await this.repository.insertAudit({
        userId: user.id,
        actorRole: 'USER',
        action: 'AUTH_REGISTERED',
        entity: 'USER',
        entityId: user.id,
        ipHash: hashIp(client.ip),
      });
    }
    // Provider profile changes never rewrite local email, roles or lifecycle status.
    if (user.status === 'PENDING_VERIFICATION') throw new AppException('AUTH_EMAIL_NOT_VERIFIED');
    await this.repository.insertAudit({
      userId: user.id,
      actorRole: 'USER',
      action: 'AUTH_LOGIN',
      entity: 'USER',
      entityId: user.id,
      ipHash: hashIp(client.ip),
    });
    return this.startSession(user, { ...client, clientType: 'WEB' }, identity);
  }

  async completeEmailSignIn(proof: EmailSignInProof, client: ClientContext) {
    if (
      !this.env.FEATURE_FIREBASE_AUTH ||
      !this.env.FEATURE_FIREBASE_EMAIL_SIGN_IN ||
      client.clientType !== 'WEB'
    )
      throw new AppException('FEATURE_DISABLED');
    // No linked provider is asserted: inbox possession is the credential here.
    const issued = new Date(proof.issuedAt);
    if (!(await this.firebase.mailboxEmailStillCurrent(proof.uid, proof.email, issued)))
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    const user = await this.repository.findUserById(proof.userId);
    if (
      !user ||
      !canUseEmailSignIn(user) ||
      user.firebaseUid !== proof.uid ||
      user.email !== proof.email
    )
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    await this.repository.insertAudit({
      userId: user.id,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      entity: 'USER',
      entityId: user.id,
      ipHash: hashIp(client.ip),
    });
    return this.startSession(user, client, issued);
  }

  async resumeMailboxSignIn(proof: MailboxContinuation, client: ClientContext) {
    if (
      !this.env.FEATURE_FIREBASE_MAILBOX_RESUME ||
      !this.env.FEATURE_FIREBASE_MAILBOX_LINKING ||
      !this.env.FEATURE_FIREBASE_AUTH ||
      client.clientType !== 'WEB'
    )
      throw new AppException('FEATURE_DISABLED');
    if (!(await this.firebase.mailboxIdentityStillCurrent(proof)))
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    const user = await this.repository.findUserById(proof.userId);
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      user.role !== 'USER' ||
      user.deletionRequestedAt !== null ||
      !user.emailVerifiedAt ||
      user.email !== proof.email ||
      user.firebaseUid !== proof.uid ||
      !user.firebaseApprovedMethods ||
      !approvedFirebaseIdentity(user.firebaseApprovedMethods, proof)
    )
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    await this.repository.insertAudit({
      userId: user.id,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      entity: 'USER',
      entityId: user.id,
      ipHash: hashIp(client.ip),
    });
    return this.startSession(user, client, proof);
  }

  async firebaseDeletionUid(userId: string, authSessionId: string, identity?: FirebaseIdentity) {
    const user = await this.repository.findUserById(userId);
    if (!user?.firebaseUid || user.passwordHash !== null || user.status !== 'ACTIVE')
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    if (
      user.firebaseApprovedMethods &&
      (!identity || !approvedFirebaseIdentity(user.firebaseApprovedMethods, identity))
    )
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    const session = await this.repository.findSessionByIdForUser(userId, authSessionId);
    if (
      !session ||
      session.clientType !== 'WEB' ||
      session.revokedAt ||
      session.expiresAt <= this.clock.now()
    )
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    return user.firebaseUid;
  }

  async issueHandoff(
    userId: string,
    authSessionId: string,
    input: AuthHandoffIssueInput,
    client: ClientContext,
  ): Promise<AuthHandoffIssueResult> {
    if (client.clientType !== 'WEB') throw new AppException('FORBIDDEN');
    const user = await this.repository.findUserById(userId);
    if (!user || user.status !== 'ACTIVE') throw new AppException('AUTH_INVALID_CREDENTIALS');
    const session = await this.repository.findSessionByIdForUser(userId, authSessionId);
    if (
      !session ||
      session.clientType !== 'WEB' ||
      session.revokedAt ||
      session.expiresAt <= this.clock.now()
    )
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    if (user.firebaseUid && !session.firebaseAuthenticatedAt)
      throw new AppException('AUTH_INVALID_CREDENTIALS');

    const code = generateToken();
    const payload = {
      userId: user.id,
      codeChallenge: input.codeChallenge,
      clientType: input.clientType,
      ...(session.firebaseAuthenticatedAt
        ? { firebaseAuthenticatedAt: session.firebaseAuthenticatedAt.toISOString() }
        : {}),
    };
    await this.redis.set(
      this.handoffKey(code),
      JSON.stringify(payload),
      'EX',
      AUTH_HANDOFF_TTL_SECONDS,
    );
    await this.repository.insertAudit({
      userId: user.id,
      actorRole: 'USER',
      action: 'AUTH_HANDOFF_ISSUED',
      entity: 'USER',
      entityId: user.id,
      ipHash: hashIp(client.ip),
    });
    return { code, expiresInSeconds: AUTH_HANDOFF_TTL_SECONDS };
  }

  async exchangeHandoff(
    input: AuthHandoffExchangeInput,
    client: ClientContext,
  ): Promise<AuthResultBody & SessionCookies> {
    if (client.clientType !== 'ANDROID' && client.clientType !== 'EXTENSION')
      throw new AppException('FORBIDDEN');
    const raw = await this.redis.getdel(this.handoffKey(input.code));
    if (!raw) throw new AppException('AUTH_TOKEN_INVALID');

    let payload: {
      userId?: unknown;
      codeChallenge?: unknown;
      clientType?: unknown;
      firebaseAuthenticatedAt?: unknown;
    };
    try {
      payload = JSON.parse(raw) as typeof payload;
    } catch {
      throw new AppException('AUTH_TOKEN_INVALID');
    }

    if (
      typeof payload.userId !== 'string' ||
      typeof payload.codeChallenge !== 'string' ||
      payload.clientType !== client.clientType
    )
      throw new AppException('AUTH_TOKEN_INVALID');

    const computedChallenge = createHash('sha256').update(input.codeVerifier).digest('base64url');
    const expectedBuf = Buffer.from(payload.codeChallenge, 'utf8');
    const actualBuf = Buffer.from(computedChallenge, 'utf8');
    if (expectedBuf.length !== actualBuf.length || !timingSafeEqual(expectedBuf, actualBuf))
      throw new AppException('AUTH_TOKEN_INVALID');

    const user = await this.repository.findUserById(payload.userId);
    if (!user || user.status !== 'ACTIVE') throw new AppException('AUTH_INVALID_CREDENTIALS');

    let firebaseAuthenticatedAt: Date | undefined;
    if (user.firebaseUid) {
      if (typeof payload.firebaseAuthenticatedAt !== 'string')
        throw new AppException('AUTH_INVALID_CREDENTIALS');
      const parsed = new Date(payload.firebaseAuthenticatedAt);
      if (Number.isNaN(parsed.getTime())) throw new AppException('AUTH_INVALID_CREDENTIALS');
      if (!(await this.firebase.identityStillCurrent(user.firebaseUid, parsed)))
        throw new AppException('AUTH_INVALID_CREDENTIALS');
      firebaseAuthenticatedAt = parsed;
    }

    await this.repository.insertAudit({
      userId: user.id,
      actorRole: 'USER',
      action: 'AUTH_LOGIN',
      entity: 'USER',
      entityId: user.id,
      ipHash: hashIp(client.ip),
    });
    return this.startSession(user, client, firebaseAuthenticatedAt);
  }

  private handoffKey(code: string): string {
    return `fokuslah:auth-handoff:${hashToken(code)}`;
  }

  private extensionLoginTokenKey(userId: string): string {
    return `fokuslah:ext-login-token:${userId}`;
  }

  /** CR-0039: issue a single-use 8-character login code stored hashed in Redis. */
  async issueExtensionLoginToken(
    userId: string,
    authSessionId: string,
    client: ClientContext,
  ): Promise<ExtensionLoginTokenResponse> {
    const user = await this.repository.findUserById(userId);
    if (!user || user.status !== 'ACTIVE') throw new AppException('FORBIDDEN');
    const session = await this.repository.findSessionByIdForUser(userId, authSessionId);
    if (!session || session.revokedAt || session.expiresAt <= this.clock.now())
      throw new AppException('FORBIDDEN');
    if (user.firebaseUid && !session.firebaseAuthenticatedAt) throw new AppException('FORBIDDEN');

    let token = '';
    for (let i = 0; i < EXTENSION_LOGIN_TOKEN_LENGTH; i++) {
      token += EXTENSION_LOGIN_TOKEN_ALPHABET[randomInt(0, EXTENSION_LOGIN_TOKEN_ALPHABET.length)];
    }
    const firebaseIso = session.firebaseAuthenticatedAt?.toISOString() ?? '';
    await this.redis.set(
      this.extensionLoginTokenKey(user.id),
      `${hashToken(token)}|${firebaseIso}`,
      'EX',
      EXTENSION_LOGIN_TOKEN_TTL_SECONDS,
    );
    await this.repository.insertAudit({
      userId: user.id,
      actorRole: 'USER',
      action: 'AUTH_EXTENSION_TOKEN_ISSUED',
      entity: 'USER',
      entityId: user.id,
      ipHash: hashIp(client.ip),
    });
    const expiresAt = new Date(
      this.clock.now().getTime() + EXTENSION_LOGIN_TOKEN_TTL_SECONDS * 1000,
    ).toISOString();
    return { token, expiresAt };
  }

  private async tryConsumeExtensionLoginToken(
    user: UserRow,
    candidate: string,
  ): Promise<{ matched: true; firebaseAuthenticatedAt?: Date } | { matched: false }> {
    if (user.status !== 'ACTIVE') return { matched: false };
    const normalized = candidate.replace(/[\s-]+/g, '').toUpperCase();
    if (normalized.length !== EXTENSION_LOGIN_TOKEN_LENGTH) return { matched: false };
    let raw: unknown;
    try {
      raw = await this.redis.eval(
        CONSUME_EXTENSION_TOKEN_LUA,
        1,
        this.extensionLoginTokenKey(user.id),
        hashToken(normalized),
      );
    } catch {
      return { matched: false };
    }
    if (typeof raw !== 'string') return { matched: false };
    const sep = raw.indexOf('|');
    const firebaseIso = sep >= 0 ? raw.slice(sep + 1) : '';
    let firebaseAuthenticatedAt: Date | undefined;
    if (user.firebaseUid) {
      if (!firebaseIso) return { matched: false };
      const parsed = new Date(firebaseIso);
      if (Number.isNaN(parsed.getTime())) return { matched: false };
      if (!(await this.firebase.identityStillCurrent(user.firebaseUid, parsed)))
        return { matched: false };
      firebaseAuthenticatedAt = parsed;
    }
    return { matched: true, firebaseAuthenticatedAt };
  }

  // FR-AUTH-06 & FR-AUTH-17: login (same error for unknown email, wrong password, or invalid token)
  async login(
    input: { email: string; password: string },
    client: ClientContext,
  ): Promise<AuthResultBody & SessionCookies> {
    const user = await this.repository.findUserByEmail(input.email);
    if (user) {
      const tokenMatch = await this.tryConsumeExtensionLoginToken(user, input.password);
      if (tokenMatch.matched) {
        await this.repository.insertAudit({
          userId: user.id,
          actorRole: 'USER',
          action: 'AUTH_LOGIN_EXTENSION_TOKEN',
          entity: 'USER',
          entityId: user.id,
          ipHash: hashIp(client.ip),
        });
        return this.startSession(user, client, tokenMatch.firebaseAuthenticatedAt);
      }
    }
    const valid =
      user?.passwordHash &&
      (await compare(input.password, user.passwordHash).catch(() => false as const));
    if (!user || !valid) {
      await this.repository.insertAudit({
        actorRole: 'USER',
        action: 'AUTH_LOGIN_FAILED',
        entity: 'USER',
        ipHash: hashIp(client.ip),
        ...(user ? { userId: user.id } : {}),
      });
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    }
    await this.repository.insertAudit({
      userId: user.id,
      actorRole: 'USER',
      action: 'AUTH_LOGIN',
      entity: 'USER',
      entityId: user.id,
      ipHash: hashIp(client.ip),
    });
    return this.startSession(user, client, undefined, true);
  }

  // FR-AUTH-07 / architecture/auth.md §2.2: rotation with reuse detection
  async refresh(
    refreshToken: string,
    client: ClientContext,
  ): Promise<AuthResultBody & SessionCookies> {
    const tokenHash = hashToken(refreshToken);

    // Concurrency grace: a second refresh within 10 s reuses the cached pair.
    const cacheKey = `fokuslah:refresh-grace:${tokenHash}`;
    const cached = await this.readGraceCache(cacheKey);
    if (cached) {
      const user = await this.authorizeCachedRefresh(cached, client);
      if (user)
        return this.buildResult(
          user,
          await this.repository.findPreferences(user.id),
          cached.tokens,
          cached.refreshToken,
          new Date(cached.expiresAt),
        );
    }

    const rotated = await this.repository.findRotationByTokenHash(tokenHash);
    if (rotated) {
      // A concurrent twin may have rotated the token a moment ago: within the grace
      // window the cached pair is returned instead of triggering reuse detection.
      const concurrent = await this.readGraceCache(cacheKey);
      if (concurrent) {
        const user = await this.authorizeCachedRefresh(concurrent, client);
        if (user)
          return this.buildResult(
            user,
            await this.repository.findPreferences(user.id),
            concurrent.tokens,
            concurrent.refreshToken,
            new Date(concurrent.expiresAt),
          );
      }
      // Reuse of a rotated token revokes the whole family (FR-AUTH-07).
      const familyId = await this.repository.findFamilyByRotation(tokenHash);
      if (familyId) await this.repository.revokeSessionsByFamily(familyId, 'REUSE_DETECTED');
      await this.repository.insertAudit({
        actorRole: 'USER',
        action: 'AUTH_REFRESH_REUSED',
        entity: 'AUTH_SESSION',
        ipHash: hashIp(client.ip),
      });
      throw new AppException('AUTH_REFRESH_REUSED');
    }

    const session = await this.repository.findSessionByRefreshHash(tokenHash);
    if (!session || session.revokedAt || session.expiresAt <= this.clock.now()) {
      throw new AppException('AUTH_REFRESH_INVALID');
    }
    const user = await this.repository.findUserById(session.userId);
    if (!user) throw new AppException('AUTH_REFRESH_INVALID');
    await this.authorizeFirebaseRefresh(user, session, client);

    const newRefresh = generateToken();
    const newHash = hashToken(newRefresh);
    const expiresAt = new Date(this.clock.now().getTime() + AUTH_REFRESH_TOKEN_TTL_DAYS * dayMs);
    const claimed = await this.repository.rotateSession(session.id, tokenHash, newHash, expiresAt);

    if (!claimed) {
      // A concurrent twin won the race between our lookup and the update.
      // Within the grace window the cached pair is returned instead of
      // triggering reuse detection (§2.2 step 6).
      const concurrent = await this.readGraceCache(cacheKey);
      if (concurrent) {
        const concurrentUser = await this.authorizeCachedRefresh(concurrent, client);
        if (concurrentUser)
          return this.buildResult(
            concurrentUser,
            await this.repository.findPreferences(concurrentUser.id),
            concurrent.tokens,
            concurrent.refreshToken,
            new Date(concurrent.expiresAt),
          );
      }
      // Outside the grace window: this is reuse of the already-rotated token.
      throw new AppException('AUTH_REFRESH_REUSED');
    }

    const tokens = this.tokens.signAccessToken({
      id: user.id,
      role: user.role,
      status: user.status,
      authSessionId: session.id,
      clientType: client.clientType,
    });
    await this.writeGraceCache(cacheKey, {
      userId: user.id,
      sessionId: session.id,
      tokens,
      refreshToken: newRefresh,
      expiresAt: expiresAt.toISOString(),
    });
    return this.buildResult(
      user,
      await this.repository.findPreferences(user.id),
      tokens,
      newRefresh,
      expiresAt,
    );
  }

  // FR-AUTH-10: logout / logout-all
  async logout(currentAuthSessionId: string): Promise<void> {
    await this.repository.revokeSession(currentAuthSessionId, 'LOGOUT');
    this.realtime.disconnectSession(currentAuthSessionId);
  }

  async logoutAll(userId: string): Promise<void> {
    const revoked = await this.repository.revokeAllUserSessions(userId, 'LOGOUT_ALL');
    for (const sessionId of revoked) this.realtime.disconnectSession(sessionId);
    await this.repository.insertAudit({
      userId,
      actorRole: 'USER',
      action: 'AUTH_LOGOUT_ALL',
      entity: 'USER',
      entityId: userId,
    });
  }

  // FR-AUTH-04: verify email (single-use, 24 h)
  async verifyEmail(
    token: string,
    client: ClientContext,
  ): Promise<AuthResultBody & SessionCookies> {
    const tokenHash = hashToken(token);
    const actionToken = await this.repository.findActionToken(tokenHash, 'EMAIL_VERIFICATION');
    if (!actionToken || actionToken.consumedAt || actionToken.expiresAt <= this.clock.now()) {
      throw new AppException('AUTH_TOKEN_INVALID');
    }
    const user = await this.repository.findUserById(actionToken.userId);
    if (!user) throw new AppException('AUTH_TOKEN_INVALID');
    if (user.emailVerifiedAt) throw new AppException('AUTH_ALREADY_VERIFIED');
    await this.repository.consumeActionToken(actionToken.id);
    const verifiedAt = this.clock.now();
    await this.repository.markUserVerified(user.id, verifiedAt);
    await this.repository.insertAudit({
      userId: user.id,
      actorRole: 'USER',
      action: 'AUTH_EMAIL_VERIFIED',
      entity: 'USER',
      entityId: user.id,
      ipHash: hashIp(client.ip),
    });
    const fresh = await this.repository.findUserById(user.id);
    if (!fresh) throw new AppException('AUTH_TOKEN_INVALID');
    // The status guard caches for 60 s; verification must be visible immediately.
    await this.redis.del(`fokuslah:status:${user.id}`);
    // The verification link may be clicked in a fresh browser: a new session.
    return this.startSession(fresh, client);
  }

  // FR-AUTH-05: resend verification
  async resendVerification(userId: string): Promise<void> {
    const user = await this.repository.findUserById(userId);
    if (!user) throw new AppException('UNAUTHENTICATED');
    if (user.emailVerifiedAt) throw new AppException('AUTH_ALREADY_VERIFIED');
    const now = this.clock.now();
    const cooldownSince = new Date(now.getTime() - AUTH_RESEND_COOLDOWN_SECONDS * 1000);
    const recent = await this.repository.countVerificationTokensSince(user.id, cooldownSince);
    if (recent > 0) throw new AppException('RATE_LIMITED');
    const daySince = new Date(now.getTime() - dayMs);
    const daily = await this.repository.countVerificationTokensSince(user.id, daySince);
    if (daily >= AUTH_RESEND_DAILY_MAX) throw new AppException('RATE_LIMITED');
    // A resend invalidates every live verification token, so only the
    // newest mailed link can verify the account (FR-AUTH-05 part 2).
    await this.repository.invalidateActionTokens(user.id, 'EMAIL_VERIFICATION');
    await this.issueVerificationEmail(user);
  }

  // FR-AUTH-09: forgot password (202 regardless of account existence)
  async forgotPassword(email: string): Promise<void> {
    const user = await this.repository.findUserByEmail(email);
    if (!user?.passwordHash) return;
    if (user.status === 'PENDING_DELETION') return;
    const now = this.clock.now();
    await this.repository.invalidateActionTokens(user.id, 'PASSWORD_RESET');
    const token = generateToken();
    await this.repository.insertActionToken({
      userId: user.id,
      purpose: 'PASSWORD_RESET',
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + AUTH_RESET_TOKEN_MINUTES * 60 * 1000),
    });
    // FR-NTF-01: auth never sends mail directly; the notification service owns
    // locale resolution, templates and the email queue.
    await this.notifications.notify({
      userId: user.id,
      type: 'PASSWORD_RESET',
      params: { token },
    });
  }

  // FR-AUTH-09: reset password revokes all sessions
  async resetPassword(token: string, password: string): Promise<void> {
    const tokenHash = hashToken(token);
    const actionToken = await this.repository.findActionToken(tokenHash, 'PASSWORD_RESET');
    if (!actionToken || actionToken.consumedAt || actionToken.expiresAt <= this.clock.now()) {
      throw new AppException('AUTH_TOKEN_INVALID');
    }
    const user = await this.repository.findUserById(actionToken.userId);
    if (!user?.passwordHash) throw new AppException('AUTH_TOKEN_INVALID');
    await this.repository.consumeActionToken(actionToken.id);
    const now = this.clock.now();
    const passwordHash = await hash(password, this.env.BCRYPT_COST ?? AUTH_BCRYPT_COST);
    await this.repository.updateUserPassword(actionToken.userId, passwordHash, now);
    const revoked = await this.repository.revokeAllUserSessions(
      actionToken.userId,
      'PASSWORD_RESET',
    );
    for (const sessionId of revoked) this.realtime.disconnectSession(sessionId);
    await this.repository.insertAudit({
      userId: actionToken.userId,
      actorRole: 'USER',
      action: 'AUTH_PASSWORD_RESET',
      entity: 'USER',
      entityId: actionToken.userId,
    });
    await this.notifications.notify({ userId: user.id, type: 'PASSWORD_CHANGED' });
  }

  // FR-AUTH-11: list/revoke sessions
  async listSessions(userId: string, currentAuthSessionId: string) {
    const sessions = await this.repository.listActiveSessions(userId);
    return sessions.map((session) => ({
      id: session.id,
      clientType: session.clientType,
      deviceLabel: session.deviceLabel,
      userAgent: session.userAgent,
      lastUsedAt: session.lastUsedAt,
      current: session.id === currentAuthSessionId,
    }));
  }

  async revokeSessionById(userId: string, sessionId: string): Promise<void> {
    const session = await this.repository.findSessionByIdForUser(userId, sessionId);
    if (!session) throw new AppException('AUTH_SESSION_NOT_FOUND');
    await this.repository.revokeSession(sessionId, 'USER_REVOKED');
    this.realtime.disconnectSession(sessionId);
  }

  private async issueVerificationEmail(user: UserRow): Promise<void> {
    const token = generateToken();
    const now = this.clock.now();
    await this.repository.insertActionToken({
      userId: user.id,
      purpose: 'EMAIL_VERIFICATION',
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + AUTH_VERIFY_TOKEN_TTL_HOURS * 60 * 60 * 1000),
    });
    await this.notifications.notify({
      userId: user.id,
      type: 'EMAIL_VERIFICATION',
      params: { token },
    });
  }

  private async startSession(
    user: UserRow,
    client: ClientContext,
    firebaseIdentity?: FirebaseIdentity | Date,
    passwordVerified = false,
  ): Promise<AuthResultBody & SessionCookies> {
    const refreshToken = generateToken();
    const expiresAt = new Date(this.clock.now().getTime() + AUTH_REFRESH_TOKEN_TTL_DAYS * dayMs);
    const session = await this.repository.createAuthSession({
      userId: user.id,
      clientType: client.clientType,
      refreshTokenHash: hashToken(refreshToken),
      expiresAt,
      ipHash: hashIp(client.ip),
      userAgent: client.userAgent,
      firebaseAuthenticatedAt:
        firebaseIdentity instanceof Date
          ? firebaseIdentity
          : firebaseIdentity && new Date(firebaseIdentity.authenticatedAt * 1000),
      verifiedFirebaseMethod:
        firebaseIdentity instanceof Date ? undefined : firebaseIdentity?.method,
      ...(passwordVerified && client.clientType === 'WEB' && user.passwordHash
        ? {
            legacyPasswordVerifiedAt: this.clock.now(),
            legacyPasswordProofVersion: hashToken(user.passwordHash),
          }
        : {}),
    });
    const authSessionId = session.id;
    const tokens = this.tokens.signAccessToken({
      id: user.id,
      role: user.role,
      status: user.status,
      authSessionId,
      clientType: client.clientType,
    });
    await this.repository.updateLastActiveAt(user.id, this.clock.now());
    return this.buildResult(
      user,
      await this.repository.findPreferences(user.id),
      tokens,
      refreshToken,
      expiresAt,
    );
  }

  private async buildResult(
    user: UserRow,
    preferences: Me['preferences'],
    tokens: IssuedTokens,
    refreshToken: string,
    expiresAt: Date,
  ): Promise<AuthResultBody & SessionCookies> {
    return {
      accessToken: tokens.accessToken,
      accessTokenExpiresAt: tokens.accessTokenExpiresAt,
      user: await this.toMe(user, preferences),
      refreshToken,
      expiresAt,
    };
  }

  /**
   * FR-USR-09: verify the current password, rotate it, revoke the other sessions
   * (and their sockets) and notify. Lives here because it owns credentials.
   */
  async changePassword(
    userId: string,
    currentAuthSessionId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.repository.findUserById(userId);
    const valid =
      user?.passwordHash && (await compare(currentPassword, user.passwordHash).catch(() => false));
    if (!user || !valid) throw new AppException('AUTH_INVALID_CREDENTIALS');
    const now = this.clock.now();
    const passwordHash = await hash(newPassword, this.env.BCRYPT_COST ?? AUTH_BCRYPT_COST);
    await this.repository.updateUserPassword(userId, passwordHash, now);
    const revoked = await this.repository.revokeOtherUserSessions(
      userId,
      currentAuthSessionId,
      'PASSWORD_CHANGED',
    );
    for (const sessionId of revoked) this.realtime.disconnectSession(sessionId);
    await this.repository.insertAudit({
      userId,
      actorRole: 'USER',
      action: 'AUTH_PASSWORD_CHANGED',
      entity: 'USER',
      entityId: userId,
    });
    await this.notifications.notify({ userId, type: 'PASSWORD_CHANGED' });
  }

  private async toMe(user: UserRow, preferences: Me['preferences']): Promise<Me> {
    const periods = await this.repository.listGoalPeriods(user.id);
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerifiedAt !== null,
      ...(user.firebaseUid ? { firebaseSignIn: true as const } : {}),
      ...(user.firebaseUid && user.passwordHash ? { legacyPasswordSignIn: true as const } : {}),
      userCategory: user.userCategory ?? null,
      focusAims: user.focusAims.filter((aim): aim is Me['focusAims'][number] =>
        (FOCUS_AIMS as readonly string[]).includes(aim),
      ),
      onboardingCompleted: user.onboardingCompletedAt !== null,
      onboarding: {
        completed: user.onboardingCompletedAt !== null,
        nextStep: nextStepOf(user, periods),
        ...(user.displayNameRequired ? { displayNameRequired: true as const } : {}),
      },
      preferences,
    };
  }

  private async authorizeFirebaseRefresh(
    user: UserRow,
    session: AuthSessionRow,
    client: ClientContext,
  ) {
    if (!user.firebaseUid) return;
    if (session.firebaseAuthenticatedAt === null && user.passwordHash !== null) return;
    if (
      session.clientType !== client.clientType ||
      (session.clientType === 'WEB' && !client.firstPartyCookie) ||
      session.revokedAt ||
      session.expiresAt <= this.clock.now() ||
      !session.firebaseAuthenticatedAt
    )
      throw new AppException('AUTH_REFRESH_INVALID');
    if (
      !(await this.firebase.identityStillCurrent(user.firebaseUid, session.firebaseAuthenticatedAt))
    ) {
      await this.repository.revokeSession(session.id, 'FIREBASE_IDENTITY_REVOKED');
      this.realtime.disconnectSession(session.id);
      throw new AppException('AUTH_REFRESH_INVALID');
    }
  }

  private async authorizeCachedRefresh(
    cached: { userId: string; sessionId?: string },
    client: ClientContext,
  ) {
    const user = await this.repository.findUserById(cached.userId);
    if (!user?.firebaseUid) return user;
    const session =
      cached.sessionId && (await this.repository.findSessionByIdForUser(user.id, cached.sessionId));
    if (!session) throw new AppException('AUTH_REFRESH_INVALID');
    await this.authorizeFirebaseRefresh(user, session, client);
    return user;
  }

  private async readGraceCache(key: string): Promise<{
    userId: string;
    sessionId?: string;
    tokens: IssuedTokens;
    refreshToken: string;
    expiresAt: string;
  } | null> {
    const raw = await this.redis.get(key);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as {
        issuedAt: number;
        userId: string;
        sessionId?: string;
        tokens: { accessToken: string; accessTokenExpiresAt: string };
        refreshToken: string;
        expiresAt: string;
      };
      // TTL is a backstop; the injected clock decides expiry (tests advance it).
      if (this.clock.now().getTime() - parsed.issuedAt >= AUTH_REFRESH_REUSE_GRACE_SECONDS * 1000) {
        await this.redis.del(key);
        return null;
      }
      return {
        userId: parsed.userId,
        sessionId: parsed.sessionId,
        tokens: {
          accessToken: parsed.tokens.accessToken,
          accessTokenExpiresAt: new Date(parsed.tokens.accessTokenExpiresAt),
        },
        refreshToken: parsed.refreshToken,
        expiresAt: parsed.expiresAt,
      };
    } catch {
      return null;
    }
  }

  private async writeGraceCache(key: string, value: unknown): Promise<void> {
    const entry = { ...(value as object), issuedAt: this.clock.now().getTime() };
    await this.redis.set(key, JSON.stringify(entry), 'EX', AUTH_REFRESH_REUSE_GRACE_SECONDS);
  }

  private async findFamilyOfRotatedToken(tokenHash: string): Promise<string | undefined> {
    return this.repository.findFamilyByRotation(tokenHash);
  }
}
