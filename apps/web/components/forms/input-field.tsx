import { useId } from 'react';

export function InputField({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const fallbackId = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={props.id ?? fallbackId} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={props.id ?? fallbackId}
        className="border rounded-md px-3 py-2 text-sm"
        {...props}
      />
    </div>
  );
}
