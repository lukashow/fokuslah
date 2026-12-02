import { browser } from 'wxt/browser';
import type { MessageKey } from './presentation';

export const message = (key: MessageKey, substitutions?: string[]) =>
  browser.i18n.getMessage(key, substitutions);

export function displayLocale() {
  // Chrome's fallback catalog is English. Reflect the actual catalog in the document language.
  const locale = message('catalogLocale');
  return locale === 'ms' || locale === 'zh-CN' ? locale : 'en';
}
