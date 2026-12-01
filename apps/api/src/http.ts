import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { API_ENV, type ApiEnv } from './config/env';
import { setRequestId } from './common/request-context';
import { ConfiguredIoAdapter } from './infrastructure/realtime/socket.adapter';

/** Shared by the listener, document builder and e2e harness; does not bind or connect. */
export const API_PREFIX = 'api/v1';

export function configureHttp(app: INestApplication): void {
  const env = app.get<ApiEnv>(API_ENV);
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix(API_PREFIX);
  app.use(helmet());
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'X-Screen-Evidence-Revision'],
  });
  app.use(cookieParser());
  app.use(setRequestId);
  app.useWebSocketAdapter(new ConfiguredIoAdapter(app, env.CORS_ORIGINS ?? []));
}
