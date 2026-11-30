import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import { ERROR_CODES, type ErrorCode } from '@fokuslah/shared';
import type { ErrorResponse } from '@fokuslah/schemas';
import type { Request, Response } from 'express';
import { requestId } from '../request-context';
import { AppException } from './app.exception';

const genericByStatus: Readonly<Record<number, ErrorCode>> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  410: 'GONE',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'UNPROCESSABLE',
  429: 'RATE_LIMITED',
};

export function formatException(
  error: unknown,
  id: string,
): { status: number; body: ErrorResponse } {
  let code: ErrorCode = 'INTERNAL_ERROR';
  let details: unknown;
  if (error instanceof AppException) {
    code = error.code;
    details = error.details;
  } else if (error instanceof HttpException) {
    code = genericByStatus[error.getStatus()] ?? 'INTERNAL_ERROR';
  } else if (error instanceof Error && 'type' in error && error.type === 'entity.too.large') {
    code = 'PAYLOAD_TOO_LARGE'; // body-parser errors do not necessarily extend HttpException
  }
  const entry = ERROR_CODES[code];
  return {
    status: entry.status,
    body: {
      error: {
        code,
        message: entry.defaultMessage,
        ...(details === undefined ? {} : { details }),
        requestId: id,
      },
    },
  };
}

@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const id = typeof req.id === 'string' ? req.id : requestId(req.headers['x-request-id']);
    const { status, body } = formatException(error, id);
    if (res.headersSent) return;
    res.setHeader('X-Request-Id', id);
    res.status(status).json(body);
  }
}
