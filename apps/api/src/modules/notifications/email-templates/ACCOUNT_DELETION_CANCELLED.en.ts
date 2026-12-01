import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Account deletion cancelled email in `en` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Your account deletion was cancelled',
    heading: 'Your account deletion was cancelled',
    paragraphs: [
      'Your account will not be deleted. If this was not you, secure your account immediately.',
    ],
    linkLabel: 'Review security settings',
    ...(vars.link ? { link: vars.link } : {}),
  });
