import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Options } from 'pino-http';
import type { ApiEnv } from '../config/env';
import { requestMetadata } from './request-context';

// Allowlist transport fields first; redact named fields as defense in depth for structured logs.
const privateFields = [
  'password',
  'currentPassword',
  'passwordHash',
  'token',
  'idToken',
  'githubAccessToken',
  'proof',
  'attempt',
  'refreshToken',
  'accessToken',
  'code',
  'state',
  'confirmation',
  'image',
  'fcmToken',
  'keys',
  'body',
  'documentText',
  'pronouns',
  'profileStatus',
  'legacyPasswordProofVersion',
  'pixels',
  'tabContext',
  'prompt',
  'embedding',
];
export const redaction = {
  paths: [
    'req.headers.authorization',
    'req.headers.cookie',
    'res.headers["set-cookie"]',
    ...privateFields.flatMap((field) => [field, `*.${field}`]),
  ],
  remove: true,
};

function completion(req: IncomingMessage, res: ServerResponse, durationMs: number) {
  return { ...requestMetadata(req), status: res.statusCode, durationMs };
}

export function logOptions(env: ApiEnv): Options {
  return {
    level: env.LOG_LEVEL,
    redact: redaction,
    wrapSerializers: false,
    quietReqLogger: true,
    quietResLogger: true,
    customAttributeKeys: { reqId: 'requestId' },
    serializers: {
      req: requestMetadata,
      res: (res: ServerResponse) => ({ status: res.statusCode }),
      err: () => ({ type: 'Error' }),
    },
    customSuccessObject: (req, res, value: { responseTime: number }) =>
      completion(req, res, value.responseTime),
    customErrorObject: (req, res, _error, value: { responseTime: number }) =>
      completion(req, res, value.responseTime),
    customErrorMessage: () => 'request failed',
    customLogLevel: (req, res) => {
      const { route } = requestMetadata(req);
      if (route === '/api/v1/health' || route === '/api/v1/health/ready') return 'debug';
      return res.statusCode >= 500 ? 'error' : 'info';
    },
  };
}
