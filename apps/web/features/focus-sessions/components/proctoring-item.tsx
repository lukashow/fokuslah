'use client';

import { Checkbox } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge } from '@/components/design';

/**
 * One proctoring method row in the Focus Proctoring checklist: the round
 * primary checkbox, the method name, its readiness/setup status and a hint.
 * Enabled methods show their setup flow as `children` below the row.
 */
export function ProctoringItem({
  checked,
  onCheckedChange,
  title,
  description,
  status,
  statusTone = 'muted',
  children,
  disabled,
  ariaLabel,
  showDetailsWhenUnchecked = false,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  title: string;
  description: string;
  /** Readiness label shown as a badge on the right ("Ready", "Not set up", …). */
  status?: string;
  statusTone?: 'muted' | 'ready' | 'warn';
  children?: React.ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  showDetailsWhenUnchecked?: boolean;
}) {
  return (
    <li className="flex flex-col">
      <div className="flex items-start gap-3 px-4 py-3.5">
        <Checkbox
          checked={checked}
          disabled={disabled}
          onCheckedChange={(value) => onCheckedChange(value === true)}
          aria-label={ariaLabel ?? title}
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-ink dark:text-white">{title}</span>
            {status ? (
              <Badge
                variant={statusTone === 'ready' ? 'sage' : statusTone === 'warn' ? 'peach' : 'neutral'}
              >
                {status}
              </Badge>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      {(checked || showDetailsWhenUnchecked) && children ? (
        <div
          className={cn(
            'mx-4 mb-3.5 rounded-lg bg-black/[0.03] p-3 dark:bg-white/5',
          )}
        >
          {children}
        </div>
      ) : null}
    </li>
  );
}
