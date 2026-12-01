import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Account deletion scheduled email in `en` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Your account deletion is scheduled',
    heading: 'Your account deletion is scheduled',
    paragraphs: [
      'Your account is scheduled for deletion in 30 days. Sign in before then to cancel.',
    ],
    linkLabel: 'Manage account',
    ...(vars.link ? { link: vars.link } : {}),
  });
