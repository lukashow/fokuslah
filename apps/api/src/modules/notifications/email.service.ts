import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import type { Locale } from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';
import { EMAIL_TEMPLATES, type CriticalEmailType } from './email-templates';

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
