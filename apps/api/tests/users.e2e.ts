import { describe, expect, it } from 'vitest';
import { useApiFixture } from './fixtures/app';

describe('M0-05 retires the mock user scaffold', () => {
  const fixture = useApiFixture();
  it('does not expose a placeholder profile before the accounts WP', async () => {
    const response = await fixture().http.get('/api/v1/users/me').expect(404);
    expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });
});
