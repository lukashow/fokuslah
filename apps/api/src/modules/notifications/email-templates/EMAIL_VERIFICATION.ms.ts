import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Email verification email in `ms` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Sahkan emel anda',
    heading: 'Sahkan emel anda',
    paragraphs: ['Selamat datang ke Fokuslah! Sahkan alamat anda untuk mengaktifkan akaun.'],
    linkLabel: 'Sahkan emel',
    ...(vars.link ? { link: vars.link } : {}),
    footer: 'Pautan ini tamat dalam 24 jam. Jika anda tidak mencipta akaun, abaikan emel ini.',
  });
