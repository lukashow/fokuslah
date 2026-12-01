import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Account deletion cancelled email in `zh-CN` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: '你的账户删除已取消',
    heading: '你的账户删除已取消',
    paragraphs: ['你的账户不会被删除。如非本人操作，请立即保护你的账户。'],
    linkLabel: '查看安全设置',
    ...(vars.link ? { link: vars.link } : {}),
  });
