import { Inject, Injectable } from '@nestjs/common';
import { AUTH_FIREBASE_REAUTH_SECONDS } from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { NotificationEmailService } from '../notifications/email.service';
import { AuthRepository } from './auth.repository';
import { generateToken, hashToken } from './auth-token.service';
import { FirebaseBroker } from './firebase-broker';
import { mailboxLinkOwnerEligible } from './mailbox-linking.policy';
import type { MailboxLinkCompleteInput } from '@fokuslah/schemas';
import type Redis from 'ioredis';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { bindMailboxRequest, promoteMailboxRequest } from './mailbox-continuation';

@Injectable()
export class MailboxChallengeService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly mail: NotificationEmailService,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly broker: FirebaseBroker,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async confirmSocial(
    method: 'google.com' | 'github.com',
    confirmation: string,
    browser?: string,
  ): Promise<void> {
    return this.confirm({ method, confirmation }, browser);
  }

  requirePasswordSetup(): void {
    this.requireEnabled();
    if (
      this.env.NODE_ENV === 'production' ||
      !this.env.FIREBASE_AUTH_EMULATOR_HOST ||
      !this.env.FIREBASE_AUTH_PROJECT_ID?.startsWith('demo-')
    )
      throw new AppException('FEATURE_DISABLED');
  }

  async confirm(input: MailboxLinkCompleteInput, browser?: string): Promise<void> {
    this.requireEnabled();
    const { method, confirmation } = input;
    if (method === 'password') this.requirePasswordSetup();
    const now = () => this.clock.now();
    const hash = hashToken(confirmation);
    const claim = await this.repository.claimMailboxLink(hash, method, now);
    const subject = method === 'password' ? claim?.firebaseUid : claim?.providerSubject;
    if (!claim || !subject) throw new AppException('AUTH_TOKEN_INVALID');
    const target = { uid: claim.firebaseUid, method, subject };
    const proof = { uid: claim.firebaseUid, email: claim.email, issuedAt: claim.createdAt };
    const committed = await this.repository.finalizeMailboxLink(
      claim.id,
      claim.userId,
      target,
      now,
      () =>
        input.method === 'password'
          ? this.broker.attachMailboxPassword({ ...proof, password: input.password })
          : this.broker.attachMailboxSocial({ ...proof, method: input.method, subject }),
    );
    if (!committed) throw new AppException('AUTH_LINK_CONFLICT');
    if (browser && this.env.FEATURE_FIREBASE_MAILBOX_RESUME) {
      await promoteMailboxRequest(this.redis, hash, browser, {
        ...target,
        userId: claim.userId,
        email: claim.email,
        authenticatedAt: Math.floor(+(method === 'password' ? now() : claim.createdAt) / 1000),
      }).catch(() => undefined);
    }
    // Delivery failure after commit cannot turn a successful attachment into a retry.
    try {
      await this.mail.sendMailboxLink({
        kind: 'connected',
        verifiedMailbox: claim.email,
        method,
        locale: await this.repository.userLocale(claim.userId),
      });
    } catch {
      // Do not log mailbox addresses or transport payloads.
    }
  }

  /** Call only after target proof has been verified server-side for social methods. */
  async issue(
    target:
      | { method: 'password'; email: string }
      | { method: 'google.com' | 'github.com'; email: string; subject: string },
    browser?: string,
  ): Promise<void> {
    this.requireEnabled();
    const owner = await this.repository.findUserByEmail(target.email.trim().toLowerCase());
    if (!owner?.firebaseUid || !mailboxLinkOwnerEligible(owner, target.method)) return;
    const confirmation = generateToken();
    const issued = await this.repository.issueMailboxLink({
      userId: owner.id,
      firebaseUid: owner.firebaseUid,
      email: owner.email,
      method: target.method,
      providerSubject: target.method === 'password' ? null : target.subject,
      confirmationHash: hashToken(confirmation),
      expiresAt: new Date(this.clock.now().getTime() + AUTH_FIREBASE_REAUTH_SECONDS * 1000),
    });
    if (!issued) return;
    if (browser && this.env.FEATURE_FIREBASE_MAILBOX_RESUME) {
      await bindMailboxRequest(this.redis, hashToken(confirmation), browser).catch(() => undefined);
    }
    await this.mail.sendMailboxLink({
      kind: 'confirmation',
      verifiedMailbox: owner.email,
      method: target.method,
      locale: await this.repository.userLocale(owner.id),
      confirmation,
    });
  }

  private requireEnabled(): void {
    if (!this.env.FEATURE_FIREBASE_AUTH || !this.env.FEATURE_FIREBASE_MAILBOX_LINKING)
      throw new AppException('FEATURE_DISABLED');
  }
}
