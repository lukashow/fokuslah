import { IdParamSchema } from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';
import { expect, it } from 'vitest';
import { formatException } from '../errors/app-exception.filter';
import { RequestValidationPipe } from './request-validation.pipe';

class IdParam extends createZodDto(IdParamSchema) {}

it('preserves safe issue paths and codes but never includes the submitted field value', () => {
  const pipe = new RequestValidationPipe();
  const result = () => pipe.transform({ id: 'PRIVATE' }, { type: 'param', metatype: IdParam });
  expect(result).toThrow();
  try {
    result();
  } catch (error) {
    const response = formatException(error, 'trace');
    expect(response).toMatchObject({
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_FAILED',
          details: {
            issues: [{ path: ['id'], code: expect.any(String), message: expect.any(String) }],
          },
        },
      },
    });
    expect(JSON.stringify(response)).not.toContain('PRIVATE');
  }
});
