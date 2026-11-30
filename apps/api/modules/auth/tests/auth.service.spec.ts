import { describe, it, expect, vi } from 'vitest';
import { AuthService } from '../auth.service';

describe('AuthService', () => {
  it('should sign jwt on login', async () => {
    const mockJwt = { sign: vi.fn().mockReturnValue('mock_token') } as any;
    const service = new AuthService(mockJwt);
    const res = await service.login({ email: 'test@example.com', password: 'password123' });
    expect(res.accessToken).toBe('mock_token');
  });
});
