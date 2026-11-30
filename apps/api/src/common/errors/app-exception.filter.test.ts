import { BadRequestException, NotFoundException } from '@nestjs/common';
import { expect, it } from 'vitest';
import { formatException } from './app-exception.filter';
import { AppException } from './app.exception';

it('uses the shared domain catalog and preserves explicit safe details', () => {
  const result = formatException(
    new AppException('SESSION_ALREADY_ACTIVE', { sessionId: 'abc' }),
    'trace',
  );
  expect(result).toMatchObject({
    status: 409,
    body: {
      error: { code: 'SESSION_ALREADY_ACTIVE', details: { sessionId: 'abc' }, requestId: 'trace' },
    },
  });
});

it('does not echo framework messages, route URLs or unknown exception data', () => {
  for (const [error, status, code] of [
    [new NotFoundException('private'), 404, 'NOT_FOUND'],
    [new BadRequestException('private'), 400, 'VALIDATION_FAILED'],
    [new Error('private'), 500, 'INTERNAL_ERROR'],
  ] as const) {
    const result = formatException(error, 'trace');
    expect(result).toMatchObject({ status, body: { error: { code, requestId: 'trace' } } });
    expect(JSON.stringify(result)).not.toContain('private');
  }
});
