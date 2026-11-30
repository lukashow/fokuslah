import { ROLES, AppRole } from '../constants/roles';

export function hasPermission(role: AppRole, _requiredPermission: string): boolean {
  if (role === ROLES.OWNER) return true;
  if (role === ROLES.ADMIN) return true;
  return false;
}
