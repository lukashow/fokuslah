const statusDots = {
  NONE: 'border-muted-foreground',
  ONLINE: 'border-emerald-600 bg-emerald-600 dark:border-emerald-400 dark:bg-emerald-400',
  OFFLINE: 'border-muted-foreground bg-muted-foreground',
  CUSTOM: 'border-violet-600 bg-violet-600 dark:border-violet-400 dark:bg-violet-400',
} as const;

export type AccountStatus = keyof typeof statusDots;

export function AccountStatusDot({ status }: { status: AccountStatus }) {
  return (
    <span
      aria-hidden="true"
      className={`block size-3 shrink-0 rounded-full border-2 ${statusDots[status]}`}
    />
  );
}
