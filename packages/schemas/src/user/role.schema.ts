import { z } from 'zod';

export const RoleSchema = z.enum(['OWNER', 'ADMIN', 'MEMBER', 'GUEST']);
export type Role = z.infer<typeof RoleSchema>;
