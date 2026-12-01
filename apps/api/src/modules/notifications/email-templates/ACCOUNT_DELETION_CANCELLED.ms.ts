import type { EmailTemplateFactory } from './format';
import { buildEmail } from './format';

/** Account deletion cancelled email in `ms` (FR-NTF-05). */
export const template: EmailTemplateFactory = (vars) =>
  buildEmail({
    subject: 'Pemadaman akaun anda dibatalkan',
    heading: 'Pemadaman akaun anda dibatalkan',
    paragraphs: ['Akaun anda tidak akan dipadam. Jika bukan anda, lindungi akaun segera.'],
    linkLabel: 'Semak tetapan keselamatan',
    ...(vars.link ? { link: vars.link } : {}),
  });
