import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Password reset email in `en` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Reset your password',
    heading: 'Reset your password',
    paragraphs: ['A password reset was requested for your account.'],
    linkLabel: 'Reset password',
    ...(vars.link ? { link: vars.link } : {}),
    footer: 'This link expires in 30 minutes. If you did not request it, ignore this email.',
  });
