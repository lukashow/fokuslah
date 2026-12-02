import { expect, it } from 'vitest';
import { invalidFields } from './catalog-validation';
const names = ['url', 'title'] as const;
it('shows only recognized field names from sanitized validation errors', () => {
  const error = {
    error: {
      code: 'VALIDATION_FAILED',
      message: 'Invalid',
      requestId: 'test',
      details: { issues: [{ path: ['url'] }, { path: ['url'] }, { path: ['raw'] }] },
    },
  };
  expect(invalidFields(error, names)).toEqual(['url']);
  expect(invalidFields({ ...error, error: { ...error.error, code: 'FORBIDDEN' } }, names)).toEqual(
    [],
  );
  expect(invalidFields(new Error(), names)).toEqual([]);
});
