import { USER_ROLES, type UserRole } from '../enums';

/**
 * Identity audit actions (FR-AUTH-13, domain-model §2.7). Values are stored
 * in `audit_logs.action`; never log passwords, hashes or raw tokens.
 */
export const AUTH_AUDIT_ACTIONS = [
  'AUTH_REGISTERED',
  'AUTH_EMAIL_VERIFIED',
  'AUTH_LOGIN',
  'AUTH_LOGIN_FAILED',
  'AUTH_REFRESH_REUSED',
  'AUTH_PASSWORD_RESET',
  'AUTH_LOGOUT_ALL',
] as const;
export type AuthAuditAction = (typeof AUTH_AUDIT_ACTIONS)[number];

/** The actor recorded on an audit row (`audit_logs.actorRole`). */
export type AuditActorRole = UserRole;
export const AUDIT_ACTOR_ROLES = USER_ROLES;

/** The audited entity for identity actions is always the user account. */
export const AUDIT_ENTITY_USER = 'USER';
