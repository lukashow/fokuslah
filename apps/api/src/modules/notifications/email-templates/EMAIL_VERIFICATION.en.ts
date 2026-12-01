import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Email verification email in `en` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Verify your email',
    heading: 'Verify your email',
    paragraphs: ['Welcome to Fokuslah! Confirm your address to activate your account.'],
    linkLabel: 'Verify email',
    ...(vars.link ? { link: vars.link } : {}),
    footer: 'This link expires in 24 hours. If you did not create an account, ignore this email.',
  });
