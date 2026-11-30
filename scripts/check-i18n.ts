import { LOCALES, type Locale } from '@fokuslah/shared';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function messageKeys(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string' && prefix && node.trim()) return [prefix];
  if (!node || typeof node !== 'object' || Array.isArray(node) || !Object.keys(node).length) {
    throw new Error(`Expected a message or nonempty namespace at ${prefix || '<root>'}`);
  }
  return Object.entries(node).flatMap(([name, child]) => {
    if (!name || name.includes('.')) throw new Error(`Invalid message key: ${prefix}.${name}`);
    return messageKeys(child, prefix ? prefix + '.' + name : name);
  });
}

export function checkCatalogs(catalogs: Partial<Record<Locale, unknown>>): number {
  const english = new Set(messageKeys(catalogs.en));
  for (const locale of LOCALES) {
    const keys = new Set(messageKeys(catalogs[locale]));
    const missing = [...english].filter((key) => !keys.has(key));
    const extra = [...keys].filter((key) => !english.has(key));
    if (missing.length || extra.length) {
      throw new Error(`${locale}: missing [${missing.join(', ')}], extra [${extra.join(', ')}]`);
    }
  }
  return english.size;
}

if (require.main === module) {
  const load = (locale: Locale) =>
    JSON.parse(readFileSync(resolve(__dirname, `../apps/web/messages/${locale}.json`), 'utf8'));
  const keys = checkCatalogs(Object.fromEntries(LOCALES.map((locale) => [locale, load(locale)])));
  process.stdout.write(`i18n: ${keys} matching keys in ${LOCALES.length} locales.\n`);
}
