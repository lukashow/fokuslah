import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Account deletion scheduled email in `ms` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Pemadaman akaun anda dijadualkan',
    heading: 'Pemadaman akaun anda dijadualkan',
    paragraphs: ['Akaun anda akan dipadam dalam 30 hari. Log masuk sebelum itu untuk membatalkan.'],
    linkLabel: 'Urus akaun',
    ...(vars.link ? { link: vars.link } : {}),
  });
