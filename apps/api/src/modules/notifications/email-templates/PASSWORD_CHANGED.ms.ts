import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Password changed email in `ms` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Kata laluan anda telah ditukar',
    heading: 'Kata laluan anda telah ditukar',
    paragraphs: ['Kata laluan Fokuslah! anda baru ditukar. Jika bukan anda, set semula segera.'],
    linkLabel: 'Semak tetapan keselamatan',
    ...(vars.link ? { link: vars.link } : {}),
  });
