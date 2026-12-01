import Link from 'next/link';
import { Icon } from '@fokuslah/ui';

/**
 * Brand lockup: rounded tile with the target icon plus the wordmark.
 * Extracted from the header so the footer can reuse the same mark.
 * `name` is passed in (from `shell.brand`) so the component stays a
 * pure server component with no translation lookup of its own.
 */
export function BrandLogo({
  href,
  name,
  size = 'md',
}: {
  href: string;
  name: string;
  size?: 'md' | 'lg';
}) {
  const textClass =
    size === 'lg'
      ? 'text-lg font-semibold tracking-tight'
      : 'text-xl font-semibold tracking-tight';

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 rounded-control text-ink focus-visible:outline-2 dark:text-white"
    >
      <span className="inline-grid size-9 place-items-center rounded-tile bg-ink text-white dark:bg-white dark:text-ink">
        <Icon name="target-arrow" className="size-5" aria-hidden="true" />
      </span>
      <span className={textClass}>{name}</span>
    </Link>
  );
}
