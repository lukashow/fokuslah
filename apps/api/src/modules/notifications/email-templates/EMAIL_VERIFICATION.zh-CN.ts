import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Email verification email in `zh-CN` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: '验证你的邮箱',
    heading: '验证你的邮箱',
    paragraphs: ['欢迎来到 Fokuslah！确认你的地址以激活账户。'],
    linkLabel: '验证邮箱',
    ...(vars.link ? { link: vars.link } : {}),
    footer: '此链接将在 24 小时后失效。如果这不是你创建的账户，请忽略此邮件。',
  });
