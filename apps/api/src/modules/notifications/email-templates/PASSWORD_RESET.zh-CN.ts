import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Password reset email in `zh-CN` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: '重置你的密码',
    heading: '重置你的密码',
    paragraphs: ['你的账户发起了密码重置请求。'],
    linkLabel: '重置密码',
    ...(vars.link ? { link: vars.link } : {}),
    footer: '此链接将在 30 分钟后失效。如非本人操作，请忽略此邮件。',
  });
