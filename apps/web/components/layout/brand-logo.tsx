import Link from 'next/link';
import { Icon } from '@fokuslah/ui';

/**
 * Brand lockup: rounded tile with the target icon plus the wordmark.
 * Extracted from the header so the footer, auth shell and app header
 * can reuse the same mark. `name` is passed in (from `shell.brand`)
 * so the component stays a pure presentational unit with no
 * translation lookup of its own.
 */
export function BrandLogo({
  href,
  name,
  size = 'md',
}: {
  href: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const tileClass =
    size === 'sm'
      ? 'inline-grid size-8 place-items-center rounded-tile bg-ink text-white dark:bg-white dark:text-ink'
      : 'inline-grid size-9 place-items-center rounded-tile bg-ink text-white dark:bg-white dark:text-ink';
  const iconClass = size === 'sm' ? 'size-4' : 'size-5';
  const textClass =
    size === 'sm'
      ? 'text-sm font-semibold tracking-tight'
      : size === 'lg'
        ? 'text-lg font-semibold tracking-tight'
        : 'text-xl font-semibold tracking-tight';

  return (
    <Link
      prefetch
      href={href}
      className="inline-flex items-center gap-2 rounded-control text-ink focus-visible:outline-2 dark:text-white"
    >
      <span className={tileClass}>
        <Icon name="target-arrow" className={iconClass} aria-hidden="true" />
      </span>
      <span className={textClass}>{name}</span>
    </Link>
  );
}
