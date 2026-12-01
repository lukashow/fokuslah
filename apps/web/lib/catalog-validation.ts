import { isApiError } from '@fokuslah/sdk';

/** Only expose field names already known to this form, never server messages or submitted values. */
export function invalidFields<K extends string>(error: unknown, fields: readonly K[]): K[] {
  if (!isApiError(error) || error.error.code !== 'VALIDATION_FAILED') return [];
  const details = error.error.details;
  if (
    !details ||
    typeof details !== 'object' ||
    !('issues' in details) ||
    !Array.isArray(details.issues)
  )
    return [];
  const issues = details.issues;
  return fields.filter((field) =>
    issues.some(
      (issue: unknown) =>
        typeof issue === 'object' &&
        issue !== null &&
        'path' in issue &&
        Array.isArray(issue.path) &&
        issue.path[0] === field,
    ),
  );
}
