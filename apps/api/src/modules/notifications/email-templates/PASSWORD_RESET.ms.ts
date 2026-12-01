import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Password reset email in `ms` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Set semula kata laluan anda',
    heading: 'Set semula kata laluan anda',
    paragraphs: ['Set semula kata laluan telah diminta untuk akaun anda.'],
    linkLabel: 'Set semula kata laluan',
    ...(vars.link ? { link: vars.link } : {}),
    footer: 'Pautan ini tamat dalam 30 minit. Jika anda tidak memintanya, abaikan emel ini.',
  });
