/**
 * PostgreSQL `unique_violation` (SQLSTATE 23505), surfaced by the postgres driver
 * as `code`. Pass the constraint/index name when only one unique rule is expected:
 * a violation anywhere else in the transaction is not an email conflict.
 */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  const code: unknown = error.code;
  if (code !== '23505') return false;
  if (constraint === undefined) return true;
  return 'constraint' in error && error.constraint === constraint;
}
