import { rename } from 'node:fs/promises';
import { ERROR_CODES } from '@fokuslah/shared';
import { describe, expect, inject, it } from 'vitest';
import { useApiFixture } from './fixtures/app';

describe('M0-05 public health', () => {
  const fixture = useApiFixture();

  it('reports liveness without credentials or a success envelope', async () => {
    const id = '01J00000000000000000000000';
    await fixture()
      .http.get('/api/v1/health')
      .set('X-Request-Id', id)
      .expect(200, { status: 'ok' })
      .expect('X-Content-Type-Options', 'nosniff')
      .expect('X-Request-Id', id);
  });

  it('is ready with migrated Postgres, Redis and writable storage', async () => {
    await fixture().http.get('/api/v1/health/ready').expect(200, { status: 'ok' });
  });

  it('keeps liveness up but does not disclose storage paths when storage is unavailable', async () => {
    const dir = inject('e2eStorageDir');
    // Move our empty test-owned directory temporarily; works even for privileged CI users.
    await rename(dir, dir + '-offline');
    try {
      const response = await fixture().http.get('/api/v1/health/ready').expect(500);
      expect(response.body).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: ERROR_CODES.INTERNAL_ERROR.defaultMessage,
          requestId: response.headers['x-request-id'],
        },
      });
      await fixture().http.get('/api/v1/health').expect(200, { status: 'ok' });
    } finally {
      await rename(dir + '-offline', dir);
    }
  });
});
