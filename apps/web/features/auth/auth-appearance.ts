import type { Theme } from '@fokuslah/shared';

export const AUTH_THEME_COOKIE = 'fk_auth_theme';

export function readAuthAppearance(value: string | undefined): Theme {
  return value === 'LIGHT' || value === 'DARK' ? value : 'SYSTEM';
}

export function saveAuthAppearance(theme: Theme) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${AUTH_THEME_COOKIE}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}
