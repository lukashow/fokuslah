import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { z } from 'zod';
import { AUTH_FIREBASE_REAUTH_SECONDS, AUTH_RESEND_COOLDOWN_SECONDS } from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { NotificationEmailService } from '../notifications/email.service';
import { AuthRepository, type UserRow } from './auth.repository';
import { generateToken, hashToken } from './auth-token.service';

const emailProof = z.strictObject({
  userId: z.uuid(),
  uid: z.string().min(1),
  email: z.email(),
  issuedAt: z.number().int(),
});
export type EmailSignInProof = z.infer<typeof emailProof>;

export function canUseEmailSignIn(owner: UserRow) {
  return (
    owner.role === 'USER' &&
    owner.status === 'ACTIVE' &&
    !owner.deletionRequestedAt &&
    Boolean(
      owner.firebaseUid &&
      owner.emailVerifiedAt &&
      owner.firebaseApprovedMethods &&
      Object.keys(owner.firebaseApprovedMethods).length,
    )
  );
}

function proofKey(confirmation: string, browser: string) {
  return 'fokuslah:email-sign-in:' + hashToken(JSON.stringify([confirmation, browser]));
}

@Injectable()
export class EmailSignInService {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly users: AuthRepository,
    private readonly mail: NotificationEmailService,
    private readonly clock: Clock,
  ) {}

  requireEnabled() {
    if (!this.env.FEATURE_FIREBASE_AUTH || !this.env.FEATURE_FIREBASE_EMAIL_SIGN_IN)
      throw new AppException('FEATURE_DISABLED');
  }

  async request(email: string, browser: string) {
    this.requireEnabled();
    const address = email.trim().toLowerCase();
    const throttle = 'fokuslah:email-sign-in-send:' + hashToken(address);
    if (!(await this.redis.set(throttle, '1', 'EX', AUTH_RESEND_COOLDOWN_SECONDS, 'NX'))) return;
    const owner = await this.users.findUserByEmail(address);
    if (!owner?.firebaseUid || !canUseEmailSignIn(owner)) return;
    const confirmation = generateToken();
    const proof: EmailSignInProof = {
      userId: owner.id,
      uid: owner.firebaseUid,
      email: owner.email,
      issuedAt: this.clock.now().getTime(),
    };
    await this.redis.set(
      proofKey(confirmation, browser),
      JSON.stringify(proof),
      'EX',
      AUTH_FIREBASE_REAUTH_SECONDS,
    );
    await this.mail.sendEmailSignIn({
      verifiedMailbox: owner.email,
      locale: await this.users.userLocale(owner.id),
      confirmation,
    });
  }

  async redeem(confirmation: string, browser: string): Promise<EmailSignInProof> {
    this.requireEnabled();
    const raw = await this.redis.getdel(proofKey(confirmation, browser));
    const proof = raw ? emailProof.safeParse(JSON.parse(raw)) : undefined;
    const age = proof?.success ? this.clock.now().getTime() - proof.data.issuedAt : undefined;
    if (
      !proof?.success ||
      age === undefined ||
      age < 0 ||
      age >= AUTH_FIREBASE_REAUTH_SECONDS * 1000
    )
      throw new AppException('AUTH_TOKEN_INVALID');
    return proof.data;
  }
}
