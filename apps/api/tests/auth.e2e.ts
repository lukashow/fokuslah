import { describe, expect, it } from 'vitest';
import { useApiFixture } from './fixtures/app';

describe('M0-05 retires the mock auth scaffold', () => {
  const fixture = useApiFixture();
  it.each(['login', 'register'])('does not issue fake credentials from %s', async (operation) => {
    const response = await fixture().http.post(`/api/v1/auth/${operation}`).send({}).expect(404);
    expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
    expect(response.body).not.toHaveProperty('accessToken');
  });
});
