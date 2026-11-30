import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ICONS } from '../../packages/ui/src/icons/registry';
import { renderIcons, syncDrawables } from './android-icons';

test('every registry key yields a deterministic, self-contained drawable', async () => {
  const files = await renderIcons();
  assert.deepEqual(
    [...files.keys()],
    Object.keys(ICONS)
      .sort()
      .map((key) => `ic_tabler_${key.replaceAll('-', '_')}.xml`),
  );
  assert.deepEqual(await renderIcons(), files);
  for (const xml of files.values()) {
    assert.match(xml, /android:viewportWidth="24"/);
    assert.match(xml, /android:viewportHeight="24"/);
    assert.match(xml, /android:pathData="M/);
    assert.match(xml, /android:strokeWidth="2"/);
    assert.match(xml, /android:strokeLineCap="round"/);
    assert.match(xml, /android:strokeLineJoin="round"/);
    assert.doesNotMatch(xml, /currentColor|<use\b|href=|<image\b/);
  }
  // Spot-check absolute and relative coordinates, plus outline paint (not a solid fill).
  const check = files.get('ic_tabler_check.xml') ?? '';
  assert.match(check, /android:pathData="M5 12l5 5L20 7"/);
  assert.match(check, /android:strokeColor="#FF000000"/);
  assert.doesNotMatch(check, /android:fillColor=/);
});

test('uses the registry key as resource ID, resolving Tabler aliases locally', async () => {
  const fromAlias = await renderIcons({ count: 'icon-[tabler--123]' });
  const fromParent = await renderIcons({ count: 'icon-[tabler--number-123]' });
  assert.deepEqual(fromAlias, fromParent);
  assert.deepEqual([...fromAlias.keys()], ['ic_tabler_count.xml']);
  await assert.rejects(
    renderIcons({ typo: 'icon-[tabler--absent-from-the-local-set]' }),
    /Missing local Tabler icon/,
  );
  await assert.rejects(renderIcons({ '../forbidden': ICONS.home }), /Invalid icon registry entry/);
});

test('detects drift without writing, prunes owned stale files, and preserves other resources', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fokuslah-icon-test-'));
  try {
    const expected = await renderIcons({ example: ICONS.home });
    const path = join(dir, 'ic_tabler_example.xml');
    const unrelated = join(dir, 'brand.xml');
    await writeFile(unrelated, '<shape/>');
    await assert.rejects(syncDrawables(dir, expected, true), /drift/);
    await assert.rejects(readFile(path), { code: 'ENOENT' });
    await syncDrawables(dir, expected);
    const xml = await readFile(path, 'utf8');
    await writeFile(path, xml.replace('24dp', '99dp'));
    await assert.rejects(syncDrawables(dir, expected, true), /drift/);
    await syncDrawables(dir, expected);
    await syncDrawables(dir, expected, true);
    await assert.rejects(syncDrawables(dir, new Map(), true), /drift/);
    assert.equal(await readFile(path, 'utf8'), xml);
    await syncDrawables(dir, new Map());
    await assert.rejects(readFile(path), { code: 'ENOENT' });
    await writeFile(path, '<vector/>');
    await assert.rejects(syncDrawables(dir, expected), /Not a generated drawable/);
    await assert.rejects(syncDrawables(dir, new Map()), /Not a generated drawable/);
    assert.equal(await readFile(path, 'utf8'), '<vector/>');
    assert.equal(await readFile(unrelated, 'utf8'), '<shape/>');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
