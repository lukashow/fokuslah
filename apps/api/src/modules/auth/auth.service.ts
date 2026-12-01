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
  TERMS_VERSION,
  type AuthClientType,
  type Locale,
} from '@fokuslah/shared';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { isUniqueViolation } from '../../infrastructure/database/unique-violation';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { AuthResultSchema, type Me } from '@fokuslah/schemas';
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
import { AuthMailer } from './auth-mailer.service';
import { AuthRepository, type UserRow } from './auth.repository';

export interface ClientContext {
  clientType: AuthClientType;
  ip?: string;
  userAgent?: string;
}

export interface SessionCookies {
  refreshToken: string;
  expiresAt: Date;
}

const dayMs = 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly tokens: AuthTokenService,
    private readonly mailer: AuthMailer,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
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

  // FR-AUTH-06: login (same error for unknown email and wrong password)
  async login(
    input: { email: string; password: string },
    client: ClientContext,
  ): Promise<AuthResultBody & SessionCookies> {
    const user = await this.repository.findUserByEmail(input.email);
    const valid =
      user && (await compare(input.password, user.passwordHash).catch(() => false as const));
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
    return this.startSession(user, client);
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
      const user = await this.repository.findUserById(cached.userId);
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
        const user = await this.repository.findUserById(concurrent.userId);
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
        const concurrentUser = await this.repository.findUserById(concurrent.userId);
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
  }

  async logoutAll(userId: string): Promise<void> {
    await this.repository.revokeAllUserSessions(userId, 'LOGOUT_ALL');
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
    if (!user) return;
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
    const locale = await this.userLocale(user.id);
    await this.mailer.send({
      type: 'PASSWORD_RESET',
      to: user.email,
      locale,
      link: `${this.env.WEB_APP_URL}/${locale}/reset-password?token=${token}`,
    });
  }

  // FR-AUTH-09: reset password revokes all sessions
  async resetPassword(token: string, password: string): Promise<void> {
    const tokenHash = hashToken(token);
    const actionToken = await this.repository.findActionToken(tokenHash, 'PASSWORD_RESET');
    if (!actionToken || actionToken.consumedAt || actionToken.expiresAt <= this.clock.now()) {
      throw new AppException('AUTH_TOKEN_INVALID');
    }
    await this.repository.consumeActionToken(actionToken.id);
    const now = this.clock.now();
    const passwordHash = await hash(password, this.env.BCRYPT_COST ?? AUTH_BCRYPT_COST);
    await this.repository.updateUserPassword(actionToken.userId, passwordHash, now);
    await this.repository.revokeAllUserSessions(actionToken.userId, 'PASSWORD_RESET');
    await this.repository.insertAudit({
      userId: actionToken.userId,
      actorRole: 'USER',
      action: 'AUTH_PASSWORD_RESET',
      entity: 'USER',
      entityId: actionToken.userId,
    });
    const user = await this.repository.findUserById(actionToken.userId);
    if (user) {
      await this.mailer.send({
        type: 'PASSWORD_CHANGED',
        to: user.email,
        locale: await this.userLocale(user.id),
      });
    }
  }

  // FR-AUTH-11: list/revoke sessions
  async listSessions(userId: string, currentAuthSessionId: string) {
    const sessions = await this.repository.listActiveSessions(userId);
    return sessions.map((session) => ({
      id: session.id,
      clientType: session.clientType,
      deviceLabel: session.deviceLabel,
      lastUsedAt: session.lastUsedAt,
      current: session.id === currentAuthSessionId,
    }));
  }

  async revokeSessionById(userId: string, sessionId: string): Promise<void> {
    const session = await this.repository.findSessionByIdForUser(userId, sessionId);
    if (!session) throw new AppException('AUTH_SESSION_NOT_FOUND');
    await this.repository.revokeSession(sessionId, 'USER_REVOKED');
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
    const locale = await this.userLocale(user.id);
    await this.mailer.send({
      type: 'EMAIL_VERIFICATION',
      to: user.email,
      locale,
      link: `${this.env.WEB_APP_URL}/${locale}/verify-email?token=${token}`,
    });
  }

  private async userLocale(userId: string): Promise<Locale> {
    return this.repository.userLocale(userId);
  }

  private async startSession(
    user: UserRow,
    client: ClientContext,
    existingAuthSessionId?: string,
  ): Promise<AuthResultBody & SessionCookies> {
    const refreshToken = generateToken();
    const expiresAt = new Date(this.clock.now().getTime() + AUTH_REFRESH_TOKEN_TTL_DAYS * dayMs);
    let authSessionId = existingAuthSessionId;
    if (!authSessionId) {
      const session = await this.repository.createAuthSession({
        userId: user.id,
        clientType: client.clientType,
        refreshTokenHash: hashToken(refreshToken),
        expiresAt,
        ipHash: hashIp(client.ip),
        userAgent: client.userAgent,
      });
      authSessionId = session.id;
    }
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

  private buildResult(
    user: UserRow,
    preferences: Me['preferences'],
    tokens: IssuedTokens,
    refreshToken: string,
    expiresAt: Date,
  ): AuthResultBody & SessionCookies {
    return {
      accessToken: tokens.accessToken,
      accessTokenExpiresAt: tokens.accessTokenExpiresAt,
      user: this.toMe(user, preferences),
      refreshToken,
      expiresAt,
    };
  }

  private toMe(user: UserRow, preferences: Me['preferences']): Me {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerifiedAt !== null,
      userCategory: user.userCategory ?? null,
      onboardingCompleted: user.onboardingCompletedAt !== null,
      onboarding: {
        completed: user.onboardingCompletedAt !== null,
        nextStep: user.onboardingCompletedAt ? null : 'CATEGORY',
      },
      preferences,
    };
  }

  private async readGraceCache(key: string): Promise<{
    userId: string;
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
