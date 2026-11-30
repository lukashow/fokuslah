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
