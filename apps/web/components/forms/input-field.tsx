import { useId } from 'react';

/**
 * Underline field used by the auth forms (supplied design). The label stays
 * visible for accessibility while the control reads as a minimal line input.
 */
export function InputField({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const fallbackId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={props.id ?? fallbackId}
        className="text-xs font-medium text-ink dark:text-white"
      >
        {label}
      </label>
      <input
        id={props.id ?? fallbackId}
        className="w-full border-b border-black/15 bg-transparent py-2.5 text-sm text-ink outline-none transition placeholder:text-muted-foreground focus:border-ink dark:border-white/15 dark:text-white dark:focus:border-white"
        {...props}
      />
    </div>
  );
}
