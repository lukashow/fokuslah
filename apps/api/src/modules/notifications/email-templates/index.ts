import { LOCALES } from '@fokuslah/shared';
import type { Locale } from '@fokuslah/shared';
import type { EmailTemplateFactory } from './format';
import { template as template_ACCOUNT_DELETION_CANCELLED_en } from './ACCOUNT_DELETION_CANCELLED.en';
import { template as template_ACCOUNT_DELETION_CANCELLED_ms } from './ACCOUNT_DELETION_CANCELLED.ms';
import { template as template_ACCOUNT_DELETION_CANCELLED_zh_CN } from './ACCOUNT_DELETION_CANCELLED.zh-CN';
import { template as template_ACCOUNT_DELETION_SCHEDULED_en } from './ACCOUNT_DELETION_SCHEDULED.en';
import { template as template_ACCOUNT_DELETION_SCHEDULED_ms } from './ACCOUNT_DELETION_SCHEDULED.ms';
import { template as template_ACCOUNT_DELETION_SCHEDULED_zh_CN } from './ACCOUNT_DELETION_SCHEDULED.zh-CN';
import { template as template_EMAIL_VERIFICATION_en } from './EMAIL_VERIFICATION.en';
import { template as template_EMAIL_VERIFICATION_ms } from './EMAIL_VERIFICATION.ms';
import { template as template_EMAIL_VERIFICATION_zh_CN } from './EMAIL_VERIFICATION.zh-CN';
import { template as template_PASSWORD_CHANGED_en } from './PASSWORD_CHANGED.en';
import { template as template_PASSWORD_CHANGED_ms } from './PASSWORD_CHANGED.ms';
import { template as template_PASSWORD_CHANGED_zh_CN } from './PASSWORD_CHANGED.zh-CN';
import { template as template_PASSWORD_RESET_en } from './PASSWORD_RESET.en';
import { template as template_PASSWORD_RESET_ms } from './PASSWORD_RESET.ms';
import { template as template_PASSWORD_RESET_zh_CN } from './PASSWORD_RESET.zh-CN';

/**
 * The five critical email-only notification types (business/notifications.md §2)
 * in every supported locale. Critical emails cannot be disabled (NR-05).
 */
export const CRITICAL_EMAIL_TYPES = [
  'EMAIL_VERIFICATION',
  'PASSWORD_RESET',
  'PASSWORD_CHANGED',
  'ACCOUNT_DELETION_SCHEDULED',
  'ACCOUNT_DELETION_CANCELLED',
] as const;

export type CriticalEmailType = (typeof CRITICAL_EMAIL_TYPES)[number];

export const EMAIL_TEMPLATES: Record<CriticalEmailType, Record<Locale, EmailTemplateFactory>> = {
  EMAIL_VERIFICATION: {
    en: template_EMAIL_VERIFICATION_en,
    ms: template_EMAIL_VERIFICATION_ms,
    'zh-CN': template_EMAIL_VERIFICATION_zh_CN,
  },
  PASSWORD_RESET: {
    en: template_PASSWORD_RESET_en,
    ms: template_PASSWORD_RESET_ms,
    'zh-CN': template_PASSWORD_RESET_zh_CN,
  },
  PASSWORD_CHANGED: {
    en: template_PASSWORD_CHANGED_en,
    ms: template_PASSWORD_CHANGED_ms,
    'zh-CN': template_PASSWORD_CHANGED_zh_CN,
  },
  ACCOUNT_DELETION_SCHEDULED: {
    en: template_ACCOUNT_DELETION_SCHEDULED_en,
    ms: template_ACCOUNT_DELETION_SCHEDULED_ms,
    'zh-CN': template_ACCOUNT_DELETION_SCHEDULED_zh_CN,
  },
  ACCOUNT_DELETION_CANCELLED: {
    en: template_ACCOUNT_DELETION_CANCELLED_en,
    ms: template_ACCOUNT_DELETION_CANCELLED_ms,
    'zh-CN': template_ACCOUNT_DELETION_CANCELLED_zh_CN,
  },
};

/** Every locale is guaranteed by the type above; LOCALES keeps generation honest. */
export const EMAIL_TEMPLATE_LOCALES = LOCALES;
