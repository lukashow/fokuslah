import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Account deletion scheduled email in `zh-CN` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: '你的账户已安排删除',
    heading: '你的账户已安排删除',
    paragraphs: ['你的账户将在 30 天后删除。如需取消，请在此之前登录。'],
    linkLabel: '管理账户',
    ...(vars.link ? { link: vars.link } : {}),
  });
