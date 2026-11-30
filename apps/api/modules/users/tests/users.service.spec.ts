import { describe, it, expect } from 'vitest';
import { UsersService } from '../users.service';

describe('UsersService', () => {
  it('returns profile', async () => {
    const service = new UsersService({} as any);
    const profile = await service.getProfile('123');
    expect(profile.id).toBe('123');
  });
});
