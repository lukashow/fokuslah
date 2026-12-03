import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { generatedChanges } from './check-generated';
import { generateLimitsJson } from './generate-limits-json';
import { generateSdk } from './generate-sdk';

test('SDK generation follows the input contract, is repeatable and preserves good output on failure', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fokuslah-codegen-'));
  const input = join(dir, 'contract.json');
  const output = join(dir, 'schema.d.ts');
  try {
    await writeFile(
      input,
      JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'Fixture', version: '1' },
        paths: {
          '/fixture': {
            get: { operationId: 'fixture_read', responses: { '204': { description: 'Done' } } },
          },
        },
        components: { schemas: { JpegPart: { type: 'string', format: 'binary' } } },
      }),
    );
    await generateSdk(input, output);
    const generated = await readFile(output, 'utf8');
    const { mtimeMs } = await stat(output);
    assert.match(generated, /fixture_read/);
    assert.match(generated, /JpegPart: Blob/);
    await generateSdk(input, output);
    assert.equal(await readFile(output, 'utf8'), generated);
    assert.equal((await stat(output)).mtimeMs, mtimeMs);
    await writeFile(input, '{ broken');
    await assert.rejects(generateSdk(input, output));
    assert.equal(await readFile(output, 'utf8'), generated);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('drift detects fresh outputs even before git tracks them and ignores unrelated edits', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fokuslah-drift-'));
  try {
    execFileSync('git', ['init', '--quiet', dir]);
    await writeFile(join(dir, 'unrelated.txt'), 'not generated');
    assert.equal(generatedChanges(dir), '');
    const resources = 'apps/android/app/src/main/res/drawable';
    await mkdir(join(dir, resources), { recursive: true });
    await writeFile(join(dir, resources, 'ic_tabler_fixture.xml'), '<vector/>');
    assert.match(generatedChanges(dir), /ic_tabler_fixture\.xml/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('limits JSON generation is deterministic and exports sorted shared limits', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fokuslah-limits-'));
  const output = join(dir, 'limits.generated.json');
  try {
    await generateLimitsJson(output);
    const first = await readFile(output, 'utf8');
    const parsed = JSON.parse(first) as Record<string, unknown>;
    const keys = Object.keys(parsed);
    assert.ok(keys.length > 20);
    assert.deepEqual(
      keys,
      [...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
    );
    const { mtimeMs } = await stat(output);
    await generateLimitsJson(output);
    assert.equal(await readFile(output, 'utf8'), first);
    assert.equal((await stat(output)).mtimeMs, mtimeMs);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
