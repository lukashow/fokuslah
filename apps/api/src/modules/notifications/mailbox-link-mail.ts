import type { FirebaseLinkMethod } from '@fokuslah/schemas';
import type { Locale } from '@fokuslah/shared';

const copy = {
  en: {
    password: 'Email and password',
    confirm: 'Confirm a new sign-in method',
    instruction: 'Open this link to review the request. Opening it does not connect the method.',
    added: 'A sign-in method was connected',
    ignore: 'If you did not request this, do not share or confirm the link.',
  },
  ms: {
    password: 'E-mel dan kata laluan',
    confirm: 'Sahkan kaedah log masuk baharu',
    instruction:
      'Buka pautan ini untuk menyemak permintaan. Membukanya tidak menghubungkan kaedah tersebut.',
    added: 'Kaedah log masuk telah dihubungkan',
    ignore: 'Jika anda tidak membuat permintaan ini, jangan kongsi atau sahkan pautan ini.',
  },
  'zh-CN': {
    password: '邮箱和密码',
    confirm: '确认新的登录方式',
    instruction: '打开链接以查看请求。仅打开链接不会绑定登录方式。',
    added: '已绑定新的登录方式',
    ignore: '如果这不是你的请求，请勿分享链接或确认绑定。',
  },
} as const;

export type MailboxLinkMail = {
  verifiedMailbox: string;
  locale: Locale;
  method: FirebaseLinkMethod;
} & ({ kind: 'confirmation'; confirmation: string } | { kind: 'connected' });

export interface EmailSignInMail {
  verifiedMailbox: string;
  locale: Locale;
  confirmation: string;
}

export function emailSignInMessage(webAppUrl: string, mail: EmailSignInMail) {
  const title = {
    en: 'Confirm your Fokuslah! sign-in',
    ms: 'Sahkan log masuk Fokuslah! anda',
    'zh-CN': '确认你的 Fokuslah! 登录',
  }[mail.locale];
  const instructions = {
    en: 'Open this link in the browser you used to request it, then confirm sign-in. If you did not request it, ignore this email.',
    ms: 'Buka pautan ini dalam pelayar yang anda gunakan untuk memintanya, kemudian sahkan log masuk. Abaikan e-mel ini jika anda tidak memintanya.',
    'zh-CN': '请用发起请求的浏览器打开链接，然后确认登录。如果并非你本人请求，请忽略此邮件。',
  }[mail.locale];
  const url = new URL(`/${mail.locale}/auth/action?mode=emailSignIn`, webAppUrl);
  url.hash = new URLSearchParams({ confirmation: mail.confirmation }).toString();
  return { subject: title, text: [title, instructions, url.href].join('\n\n') };
}

export function mailboxLinkMessage(webAppUrl: string, mail: MailboxLinkMail) {
  const t = copy[mail.locale];
  const method = { password: t.password, 'google.com': 'Google', 'github.com': 'GitHub' }[
    mail.method
  ];
  if (mail.kind === 'connected') {
    return { subject: t.added, text: `${t.added}: ${method}` };
  }
  // The browser fragment is not sent to the HTTP server, proxy, or access log.
  const action = new URL(`/${mail.locale}/auth/action`, webAppUrl);
  action.searchParams.set('mode', 'mailboxLink');
  action.hash = new URLSearchParams({
    method: mail.method,
    confirmation: mail.confirmation,
  }).toString();
  return {
    subject: t.confirm,
    text: [`${t.confirm}: ${method}`, t.instruction, t.ignore, action.href].join('\n\n'),
  };
}
