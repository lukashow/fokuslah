import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Password changed email in `en` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Your password was changed',
    heading: 'Your password was changed',
    paragraphs: [
      'Your Fokuslah! password was just changed. If this was not you, reset it immediately.',
    ],
    linkLabel: 'Review security settings',
    ...(vars.link ? { link: vars.link } : {}),
  });
