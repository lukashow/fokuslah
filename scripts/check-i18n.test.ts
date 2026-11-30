import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkCatalogs } from './check-i18n';

test('allows translated messages and ignores key order', () => {
  assert.equal(
    checkCatalogs({
      en: { a: 'One', b: { c: 'Two' } },
      ms: { b: { c: 'Dua' }, a: 'Satu' },
      'zh-CN': { a: '一', b: { c: '二' } },
    }),
    2,
  );
});

test('reports missing and extra nested keys, not just counts', () => {
  assert.throws(
    () =>
      checkCatalogs({
        en: { a: { b: 'Hello' } },
        ms: { a: { c: 'Hai' } },
        'zh-CN': { a: { b: '你好' } },
      }),
    /ms: missing \[a\.b\], extra \[a\.c\]/,
  );
});

test('rejects blank messages and malformed namespaces', () => {
  for (const bad of ['', '   ', false, [], {}, { 'a.b': 'invalid' }]) {
    assert.throws(() =>
      checkCatalogs({ en: { a: 'Hello' }, ms: { a: bad }, 'zh-CN': { a: '你好' } }),
    );
  }
});
