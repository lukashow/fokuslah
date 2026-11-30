import * as React from 'react';

export interface IconProps extends React.HTMLAttributes<HTMLSpanElement> {
  name: string;
  label?: string;
}

/**
 * Temporary icon placeholder installed with the toolchain baseline.
 * M0-02 replaces it with the Tabler registry and the real <Icon> (ADR 0019).
 */
export function Icon({ name, label, className, ...props }: IconProps) {
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-icon={name}
      className={className}
      {...props}
    />
  );
}
