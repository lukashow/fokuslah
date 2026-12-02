import type catalog from '../../public/_locales/en/messages.json';

export type MessageKey = keyof typeof catalog;

export function failureMessage(code: string): MessageKey {
  switch (code) {
    case 'CONFLICT':
    case 'SESSION_INVALID_TRANSITION':
    case 'SESSION_NOT_FOUND':
      return 'sessionChanged';
    case 'AUTH_INVALID_CREDENTIALS':
      return 'errorLogin';
    case 'AUTH_EMAIL_NOT_VERIFIED':
      return 'errorVerify';
    case 'ENFORCEMENT_PHRASE_MISMATCH':
      return 'errorPhrase';
    case 'ENFORCEMENT_UNLOCK_LIMIT':
      return 'errorLimit';
    case 'ENFORCEMENT_UNLOCK_NOT_ALLOWED':
      return 'errorUnlock';
    default:
      return 'errorGeneric';
  }
}

export function duration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds)) return null;
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
