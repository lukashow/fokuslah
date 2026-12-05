import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { API_ENV, type ApiEnv } from './config/env';
import { configureHttp } from './http';
import { createApiDocument } from './openapi';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true, abortOnError: false });
  try {
    const env = app.get<ApiEnv>(API_ENV);
    if (env.OPENAPI_GENERATE) throw new Error('Use the offline OpenAPI entry point.');
    configureHttp(app);
    app.enableShutdownHooks();
    if (env.SWAGGER_ENABLED) {
      SwaggerModule.setup('api/docs', app, () => createApiDocument(app));
    }
    if (env.FIREBASE_AUTH_EMULATOR_HOST) await app.listen(env.PORT, '127.0.0.1');
    else await app.listen(env.PORT);
  } catch (error) {
    await app.close();
    throw error;
  }
}

void bootstrap().catch(() => {
  process.stderr.write(
    'API startup failed. Check the validated environment and local infrastructure.\n',
  );
  process.exitCode = 1;
});
