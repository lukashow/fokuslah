import { NestFactory } from '@nestjs/core';
import { vi } from 'vitest';
import { AppModule } from '../../src/app.module';
import { API_PREFIX } from '../../src/http';
import { createApiDocument } from '../../src/openapi';

export async function offlineDocument() {
  vi.stubEnv('OPENAPI_GENERATE', '1');
  try {
    const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
    try {
      app.setGlobalPrefix(API_PREFIX);
      return createApiDocument(app);
    } finally {
      await app.close();
    }
  } finally {
    vi.unstubAllEnvs();
  }
}
