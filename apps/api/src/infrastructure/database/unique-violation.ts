/** PostgreSQL `unique_violation` (SQLSTATE 23505), surfaced by the postgres driver as `code`. */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
