import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Password changed email in `zh-CN` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: '你的密码已更改',
    heading: '你的密码已更改',
    paragraphs: ['你的 Fokuslah! 密码刚刚被更改。如非本人操作，请立即重置。'],
    linkLabel: '查看安全设置',
    ...(vars.link ? { link: vars.link } : {}),
  });
