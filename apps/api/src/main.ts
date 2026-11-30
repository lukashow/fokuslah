import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { API_ENV, type ApiEnv } from './config/env';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  app.enableShutdownHooks();
  await app.listen(app.get<ApiEnv>(API_ENV).PORT);
}

void bootstrap().catch(() => {
  process.stderr.write('API startup failed. Check the validated environment.\n');
  process.exitCode = 1;
});
