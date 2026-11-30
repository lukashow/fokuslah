import { createZodValidationPipe } from 'nestjs-zod';
import { AppException } from '../errors/app.exception';

/** Never return raw input, unrecognized-key lists, submitted values or request bodies. */
export const RequestValidationPipe = createZodValidationPipe({
  createValidationException: (error: unknown) => {
    const issues =
      typeof error === 'object' &&
      error !== null &&
      'issues' in error &&
      Array.isArray(error.issues)
        ? error.issues.map((issue: { path: PropertyKey[]; code: string }) => ({
            path: issue.path.map(String),
            code: issue.code,
            message: 'Invalid value.',
          }))
        : [];
    return new AppException('VALIDATION_FAILED', { issues });
  },
});
