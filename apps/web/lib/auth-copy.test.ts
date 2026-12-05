import { expect, it } from 'vitest';
import en from '../messages/en.json';
import ms from '../messages/ms.json';
import zhCN from '../messages/zh-CN.json';

function messages(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) =>
    messages(child, path ? `${path}.${key}` : key),
  );
}

it.each(Object.entries({ en, ms, 'zh-CN': zhCN }))(
  'limits authentication vendor branding to the privacy disclosure in %s',
  (_locale, catalog) => {
    const branded = messages(catalog).filter(([, message]) => /firebase/i.test(message));
    expect(branded.map(([path]) => path)).toEqual(['legal.privacy.sections.5.body.1']);
    expect(branded.flatMap(([, message]) => message.match(/firebase/gi) ?? [])).toEqual([
      'Firebase',
    ]);
    expect(branded[0]?.[1]).toContain('Firebase Authentication (Google LLC)');
  },
);
