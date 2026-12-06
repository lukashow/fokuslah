import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import type { Locale } from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';
import { EMAIL_TEMPLATES, type CriticalEmailType } from './email-templates';
import {
  emailSignInMessage,
  mailboxLinkMessage,
  type EmailSignInMail,
  type MailboxLinkMail,
} from './mailbox-link-mail';

export interface NotificationEmail {
  to: string;
  locale: Locale;
  type: CriticalEmailType;
  /** Absolute link built from WEB_APP_URL plus the catalog deep link (FR-NTF-05). */
  link?: string;
}

/** FR-NTF-05: Nodemailer over SMTP_URL; without SMTP the message is logged and skipped. */
@Injectable()
export class NotificationEmailService {
  private readonly logger = new Logger(NotificationEmailService.name);
  private readonly transport: Transporter | undefined;

  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {
    this.transport = env.SMTP_URL ? createTransport(env.SMTP_URL) : undefined;
  }

  async sendMailboxLink(mail: MailboxLinkMail): Promise<void> {
    if (!this.env.FEATURE_FIREBASE_MAILBOX_LINKING || !this.transport)
      throw new Error('Mailbox link delivery unavailable');
    try {
      await this.transport.sendMail({
        from: this.env.MAIL_FROM,
        to: mail.verifiedMailbox,
        ...mailboxLinkMessage(this.env.WEB_APP_URL, mail),
      });
    } catch {
      // Transport errors can contain envelope addresses. Do not propagate them.
      throw new Error('Mailbox link delivery unavailable');
    }
  }

  async sendEmailSignIn(mail: EmailSignInMail): Promise<void> {
    if (!this.env.FEATURE_FIREBASE_EMAIL_SIGN_IN || !this.transport) return;
    try {
      await this.transport.sendMail({
        from: this.env.MAIL_FROM,
        to: mail.verifiedMailbox,
        ...emailSignInMessage(this.env.WEB_APP_URL, mail),
      });
    } catch {
      // Do not expose addresses, delivery URLs or SMTP payloads.
    }
  }

  async send(email: NotificationEmail): Promise<void> {
    if (!this.transport) {
      this.logger.warn(`Notification email skipped (no SMTP): ${email.type}`);
      return;
    }
    const template = EMAIL_TEMPLATES[email.type][email.locale]({ link: email.link });
    await this.transport.sendMail({
      from: this.env.MAIL_FROM,
      to: email.to,
      subject: template.subject,
      text: template.text,
      html: template.html,
    });
  }
}
