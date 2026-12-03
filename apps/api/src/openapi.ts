import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { clientToServerEvents, serverToClientEvents } from '@fokuslah/contracts';
import { z } from 'zod';
import { AppModule } from './app.module';

import { API_PREFIX } from './http';

export function createApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Fokuslah! API')
    .setVersion('1.0.0')
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build();
  const document = cleanupOpenApiDoc(SwaggerModule.createDocument(app, config));
  const schemas = ((document.components ??= {}).schemas ??= {});
  // Zod emits JSON Schema's content* keywords on z.file() even for OpenAPI 3.0.
  // Binary parts in 3.0 use string/binary and per-part request-body encoding instead.
  if (document.openapi.startsWith('3.0.')) {
    for (const schema of Object.values(schemas)) {
      if (!('properties' in schema)) continue;
      for (const part of Object.values(schema.properties ?? {})) {
        if (!('format' in part) || part.format !== 'binary' || part.type !== 'string') continue;
        if ('contentEncoding' in part) delete part.contentEncoding;
        if ('contentMediaType' in part) delete part.contentMediaType;
      }
    }
  }
  // z.union([z.literal(5), z.literal(10), z.literal(15)]) emits anyOf of single-value
  // number enums. The Kotlin generator turns that into a BigDecimal-backed enum with
  // mismatched String arguments (PROJECT_STATE issue 23), while OpenAPI 3.0 permits a
  // plain integer enum for the same values. Compact only that exact shape; branches
  // with mixed types or non-integer values keep the anyOf.
  for (const schema of Object.values(schemas)) {
    if (!('properties' in schema)) continue;
    for (const part of Object.values(schema.properties ?? {})) {
      if (!('anyOf' in part) || !Array.isArray(part.anyOf) || part.anyOf.length < 2) continue;
      const branches: unknown[] = part.anyOf;
      const isSingleIntegerEnum = (branch: unknown): branch is { type: string; enum: unknown[] } =>
        typeof branch === 'object' &&
        branch !== null &&
        (branch as { type?: unknown }).type === 'number' &&
        Array.isArray((branch as { enum?: unknown }).enum) &&
        ((branch as { enum?: unknown }).enum as unknown[]).length === 1 &&
        Number.isInteger(((branch as { enum?: unknown }).enum as unknown[])[0]);
      if (!branches.every(isSingleIntegerEnum)) continue;
      part.type = 'integer';
      part.enum = branches.map((branch) => isSingleIntegerEnum(branch) && branch.enum[0]);
      delete part.anyOf;
    }
  }
  for (const [event, payload] of Object.entries({
    ...serverToClientEvents,
    ...clientToServerEvents,
  })) {
    const name =
      'Realtime' +
      event
        .split(/[:-]/)
        .map((part) => part[0].toUpperCase() + part.slice(1))
        .join('');
    if (name in schemas) throw new Error('Duplicate realtime component: ' + name);
    const component = {
      ...z.toJSONSchema(payload, { target: 'openapi-3.0' }),
      'x-fokuslah-realtime': event,
    };
    Object.assign(schemas, { [name]: component });
  }
  // Zod serializes z.union([z.literal(5), z.literal(10), z.literal(15)]) as anyOf
  // of single-value enums. Flatten these into a single enum array (preserving
  // sibling metadata and emitting integer when all literals are integers) so the
  // Kotlin OpenAPI generator produces a compilable model (known issue #23).
  for (const schema of Object.values(schemas)) {
    if (!('properties' in schema)) continue;
    const props = (schema as Record<string, unknown>).properties as Record<
      string,
      Record<string, unknown>
    >;
    for (const [key, prop] of Object.entries(props)) {
      if (
        prop.type === 'integer' &&
        !prop.format &&
        ((typeof prop.maximum === 'number' && prop.maximum > 2147483647) ||
          (typeof prop.minimum === 'number' && prop.minimum < -2147483648))
      ) {
        prop.format = 'int64';
      }
      const anyOf = prop.anyOf;
      if (!Array.isArray(anyOf)) continue;
      const items = anyOf as Record<string, unknown>[];
      if (
        items.length > 1 &&
        items.every(
          (i) => Array.isArray(i.enum) && i.enum.length === 1 && typeof i.type === 'string',
        )
      ) {
        const types = new Set(items.map((i) => i.type as string));
        if (types.size === 1) {
          const values = items.map((i) => (i.enum as unknown[])[0]);
          const onlyType = [...types][0];
          const flatType =
            onlyType === 'number' &&
            values.every((v) => typeof v === 'number' && Number.isInteger(v))
              ? 'integer'
              : onlyType;
          const { anyOf: _dropped, ...rest } = prop;
          void _dropped;
          props[key] = { ...rest, type: flatType, enum: values };
        }
      }
    }
  }
  return document;
}

// The CLI runs in a dedicated process. No listen(), init(), DB connections or workers.
async function printOfflineDocument(): Promise<void> {
  process.env.OPENAPI_GENERATE = '1';
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  try {
    app.setGlobalPrefix(API_PREFIX);
    const document = createApiDocument(app);
    process.stdout.write(
      JSON.stringify(
        document,
        (_key, value: unknown) => {
          if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
          return Object.fromEntries(
            Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
          );
        },
        2,
      ) + '\n',
    );
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  void printOfflineDocument().catch(() => {
    process.stderr.write('OpenAPI generation failed.\n');
    process.exitCode = 1;
  });
}
