import { Inject, Injectable, Logger } from '@nestjs/common';
import type { SendMailOptions, Transporter } from 'nodemailer';
import { createTransport } from 'nodemailer';
import { LOCALES, type Locale } from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';

/** Transactional email for the auth flow (FR-NTF-05 shape; M1-02 moves this into NotificationService). */
export interface AuthEmail {
  type: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET' | 'PASSWORD_CHANGED';
  to: string;
  locale: Locale;
  link?: string;
}

const subjects: Record<AuthEmail['type'], Record<Locale, string>> = {
  EMAIL_VERIFICATION: {
    en: 'Verify your email',
    ms: 'Sahkan emel anda',
    'zh-CN': '验证你的邮箱',
  },
  PASSWORD_RESET: {
    en: 'Reset your password',
    ms: 'Set semula kata laluan anda',
    'zh-CN': '重置你的密码',
  },
  PASSWORD_CHANGED: {
    en: 'Your password was changed',
    ms: 'Kata laluan anda telah ditukar',
    'zh-CN': '你的密码已更改',
  },
};

const bodies: Record<AuthEmail['type'], Record<Locale, string>> = {
  EMAIL_VERIFICATION: {
    en: 'Welcome to Fokuslah! Confirm your address to activate your account:',
    ms: 'Selamat datang ke Fokuslah! Sahkan alamat anda untuk mengaktifkan akaun:',
    'zh-CN': '欢迎来到 Fokuslah！确认你的地址以激活账户：',
  },
  PASSWORD_RESET: {
    en: 'A password reset was requested for your account. This link expires in 30 minutes:',
    ms: 'Set semula kata laluan telah diminta untuk akaun anda. Pautan ini tamat dalam 30 minit:',
    'zh-CN': '你的账户发起了密码重置请求。此链接将在 30 分钟后失效：',
  },
  PASSWORD_CHANGED: {
    en: 'Your Fokuslah! password was just changed. If this was not you, reset it immediately.',
    ms: 'Kata laluan Fokuslah! anda baru ditukar. Jika bukan anda, set semula segera.',
    'zh-CN': '你的 Fokuslah! 密码刚刚被更改。如非本人操作，请立即重置。',
  },
};

@Injectable()
export class AuthMailer {
  private readonly logger = new Logger(AuthMailer.name);
  private readonly transport: Transporter | undefined;

  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {
    // Without SMTP configured, email is skipped (logged) — auth still works.
    this.transport = env.SMTP_URL ? createTransport(env.SMTP_URL) : undefined;
  }

  /** NR-09 spirit: delivery failures never block the triggering request. */
  async send(email: AuthEmail): Promise<void> {
    if (!this.transport) {
      this.logger.warn(`SMTP not configured; skipped ${email.type} email`);
      return;
    }
    const locale = LOCALES.includes(email.locale) ? email.locale : 'en';
    const mail: SendMailOptions = {
      from: this.env.MAIL_FROM,
      to: email.to,
      subject: subjects[email.type][locale],
      text: email.link
        ? `${bodies[email.type][locale]}\n${email.link}\n`
        : bodies[email.type][locale],
    };
    try {
      await this.transport.sendMail(mail);
    } catch {
      // Never log the recipient, subject or link content on failure.
      this.logger.warn(`Email delivery failed (${email.type})`);
    }
  }
}
