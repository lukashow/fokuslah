import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { checkNoDupDto, extractOpenApiModelNames, toKotlinModelName } from './check-no-dup-dto';
import { workspace } from './codegen-output';

test('normalizes OpenAPI schema names to Kotlin SDK class names', () => {
  assert.equal(toKotlinModelName('LoginDto'), 'LoginDto');
  assert.equal(toKotlinModelName('AuthResultDto_Output'), 'AuthResultDtoOutput');
  assert.equal(toKotlinModelName('ErrorResponse'), 'ErrorResponse');
});

test('derives inline nested object and array item model names from OpenAPI without Gradle', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fokuslah-nodup-nested-'));
  try {
    const openapi = join(dir, 'openapi.json');
    await writeFile(
      openapi,
      JSON.stringify({
        components: {
          schemas: {
            ErrorResponse: {
              type: 'object',
              properties: {
                error: { type: 'object', properties: { code: { type: 'string' } } },
              },
            },
            SessionListDto_Output: {
              type: 'array',
              items: { type: 'object', properties: { id: { type: 'string' } } },
            },
          },
        },
      }),
    );

    const names = extractOpenApiModelNames(openapi);
    assert.ok(names.has('ErrorResponse'));
    assert.ok(names.has('ErrorResponseError'));
    assert.ok(names.has('SessionListDtoOutput'));
    assert.ok(names.has('SessionListDtoOutputInner'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('passes when Android sources do not duplicate SDK models and allows data/local serializables', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fokuslah-nodup-ok-'));
  try {
    const openapi = join(dir, 'openapi.json');
    const src = join(dir, 'android/src/main');
    await writeFile(
      openapi,
      JSON.stringify({
        components: { schemas: { LoginDto: {}, AuthResultDto_Output: {} } },
      }),
    );
    await mkdir(join(src, 'java/com/example/data/api'), { recursive: true });
    await mkdir(join(src, 'java/com/example/data/local'), { recursive: true });
    await writeFile(
      join(src, 'java/com/example/data/api/AuthRepository.kt'),
      'package com.example\nclass AuthRepository\n',
    );
    await writeFile(
      join(src, 'java/com/example/data/local/LocalPrefs.kt'),
      'package com.example\n@Serializable\ndata class LocalPrefs(val dark: Boolean)\n',
    );

    const result = checkNoDupDto({
      openapiPath: openapi,
      sdkModelDir: join(dir, 'missing-sdk'),
      androidMainDir: src,
    });
    assert.deepEqual(result.violations, []);
    assert.ok(result.sdkModelCount >= 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('detects inline duplicates, kotlin/ root DTOs, data/dto serializables, and hand-written Retrofit interfaces', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fokuslah-nodup-fail-'));
  try {
    const openapi = join(dir, 'openapi.json');
    const src = join(dir, 'android/src/main');
    await writeFile(
      openapi,
      JSON.stringify({
        components: {
          schemas: {
            ErrorResponse: {
              type: 'object',
              properties: { error: { type: 'object', properties: { code: { type: 'string' } } } },
            },
          },
        },
      }),
    );
    await mkdir(join(src, 'kotlin/com/example/data/dto'), { recursive: true });
    await writeFile(
      join(src, 'kotlin/com/example/data/dto/BadAuth.kt'),
      [
        'package com.example',
        'import kotlinx.serialization.Serializable',
        'private data class ErrorResponseError(val code: String)',
        '@Serializable',
        'private data class HandWrittenLogin(val email: String)',
        'interface HandWrittenApi {',
        '  @POST("api/v1/auth/login")',
        '  suspend fun login()',
        '}',
      ].join('\n'),
    );

    const result = checkNoDupDto({
      openapiPath: openapi,
      sdkModelDir: join(dir, 'missing-sdk'),
      androidMainDir: src,
    });
    assert.equal(result.violations.length, 3);
    assert.ok(result.violations.some((v) => v.includes('ErrorResponseError')));
    assert.ok(result.violations.some((v) => v.includes('HandWrittenLogin')));
    assert.ok(result.violations.some((v) => v.includes('Retrofit HTTP interface')));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('throws when OpenAPI contract has no schemas', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fokuslah-nodup-empty-'));
  try {
    const openapi = join(dir, 'openapi.json');
    await writeFile(openapi, JSON.stringify({ components: { schemas: {} } }));
    assert.throws(() =>
      checkNoDupDto({ openapiPath: openapi, androidMainDir: join(dir, 'android') }),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('OpenAPI extractor covers all generated Kotlin SDK models and workspace passes', () => {
  const openapiNames = extractOpenApiModelNames(
    resolve(workspace, 'packages/contracts/openapi.json'),
  );
  const sdkModelDir = resolve(
    workspace,
    'packages/sdk/kotlin/build/generated/openapi/src/main/kotlin/com/stuckqueuevalley/fokuslah/sdk/model',
  );
  if (existsSync(sdkModelDir)) {
    const generatedModelFiles = readdirSync(sdkModelDir)
      .filter((f) => f.endsWith('.kt'))
      .map((f) => f.slice(0, -3));
    const missing = generatedModelFiles.filter((n) => !openapiNames.has(n));
    assert.deepEqual(missing, []);
  }
  const result = checkNoDupDto();
  assert.deepEqual(result.violations, []);
  assert.ok(result.sdkModelCount > 200);
});
