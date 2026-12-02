import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AUTH_ACCESS_TOKEN_SECONDS,
  AUTH_TOKEN_BYTES,
  type AuthClientType,
  type UserStatus,
  type UserRole,
} from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';
import { Clock } from '../../common/clock/clock';
import type { CurrentUser } from '../../common/auth/current-user.decorator';

export interface IssuedTokens {
  accessToken: string;
  accessTokenExpiresAt: Date;
}

/** URL-safe opaque token (raw form only ever exists in memory or the issuing response). */
export function generateToken(): string {
  return randomBytes(AUTH_TOKEN_BYTES).toString('base64url');
}

/** SHA-256 hex digest for storage (refresh tokens, action tokens). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** One-way digest identifying an IP in audit logs; never the address itself. */
export function hashIp(ip: string | undefined): string | undefined {
  return ip ? createHash('sha256').update(ip).digest('hex') : undefined;
}

@Injectable()
export class AuthTokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly clock: Clock,
  ) {}

  signAccessToken(user: {
    id: string;
    role: UserRole;
    status: UserStatus;
    authSessionId: string;
    clientType: AuthClientType;
  }): IssuedTokens {
    // The clock drives iat; the same instant is reported to clients as expiry.
    const issued = Math.floor(this.clock.now().getTime() / 1000);
    const accessToken = this.jwt.sign(
      { role: user.role, st: user.status, ctp: user.clientType, fsid: null },
      {
        secret: this.env.JWT_ACCESS_SECRET,
        subject: user.id,
        jwtid: user.authSessionId,
        issuer: 'fokuslah-api',
        audience: 'fokuslah',
        expiresIn: AUTH_ACCESS_TOKEN_SECONDS,
      },
    );
    return {
      accessToken,
      accessTokenExpiresAt: new Date((issued + AUTH_ACCESS_TOKEN_SECONDS) * 1000),
    };
  }

  /**
   * Camera companion token (architecture/auth.md §2): no refresh, valid until `expiresAt`
   * (bind window or COMPANION_MAX_HOURS). The DB row stays authoritative: revocation and
   * the bound session are checked on every connection.
   */
  signCompanionToken(
    user: { id: string; role: UserRole; status: UserStatus; authSessionId: string },
    focusSessionId: string | null,
    expiresAt: Date,
  ): IssuedTokens {
    const lifetime = Math.max(
      1,
      Math.floor((expiresAt.getTime() - this.clock.now().getTime()) / 1000),
    );
    const accessToken = this.jwt.sign(
      { role: user.role, st: user.status, ctp: 'CAMERA_COMPANION', fsid: focusSessionId },
      {
        secret: this.env.JWT_ACCESS_SECRET,
        subject: user.id,
        jwtid: user.authSessionId,
        issuer: 'fokuslah-api',
        audience: 'fokuslah',
        expiresIn: lifetime,
      },
    );
    return { accessToken, accessTokenExpiresAt: expiresAt };
  }

  verifyAccessToken(token: string): CurrentUser | null {
    try {
      const claims = this.jwt.verify<{
        sub: string;
        jti: string;
        role: CurrentUser['role'];
        st: CurrentUser['status'];
        ctp: CurrentUser['clientType'];
      }>(token, {
        secret: this.env.JWT_ACCESS_SECRET,
        issuer: 'fokuslah-api',
        audience: 'fokuslah',
      });
      return {
        id: claims.sub,
        role: claims.role,
        status: claims.st,
        authSessionId: claims.jti,
        clientType: claims.ctp,
      };
    } catch {
      return null;
    }
  }
}
