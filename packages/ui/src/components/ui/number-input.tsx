'use client';

import { useRef } from 'react';

import { cn } from '@fokuslah/ui/lib/utils';
import { Icon } from '../../icons/icon';
import { Input } from './input';

export interface NumberInputProps extends Omit<
  React.ComponentProps<'input'>,
  'type' | 'min' | 'max' | 'step'
> {
  /**
   * Inclusive lower bound; buttons stop there. Accepts a string for
   * react-hook-form's register() return, which types min/max as string|number.
   */
  min?: number | string;
  /** Inclusive upper bound; buttons stop there. */
  max?: number | string;
  /** Step for the buttons. Defaults to 1. */
  step?: number;
  /** Accessible name for the decrement button (required). */
  decrementLabel: string;
  /** Accessible name for the increment button (required). */
  incrementLabel: string;
}

/**
 * Number input with custom stepper buttons on the right (chevron up above
 * chevron down) instead of the browser-native spinners. The underlying input
 * keeps native keyboard semantics (arrow keys, PageUp/PageDown, min/max
 * clamping); the buttons step by `step`.
 */
export function NumberInput({
  className,
  min,
  max,
  step = 1,
  decrementLabel,
  incrementLabel,
  disabled,
  onChange,
  value,
  ...props
}: NumberInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const minNumber = typeof min === 'string' ? Number(min) : min;
  const maxNumber = typeof max === 'string' ? Number(max) : max;

  const clamp = (next: number): number => {
    let result = next;
    if (typeof minNumber === 'number' && Number.isFinite(minNumber) && result < minNumber)
      result = minNumber;
    if (typeof maxNumber === 'number' && Number.isFinite(maxNumber) && result > maxNumber)
      result = maxNumber;
    return result;
  };

  const nudge = (direction: -1 | 1) => {
    const input = inputRef.current;
    if (!input || disabled) return;
    const current = input.value === '' ? null : Number(input.value);
    // Empty input steps from the minimum (or 0 when unbounded).
    const base =
      current === null || Number.isNaN(current)
        ? (minNumber !== undefined && Number.isFinite(minNumber) ? minNumber : 0)
        : current;
    const next = clamp(base + direction * step);
    if (String(next) === input.value) return;
    // Set the value through the native setter so React treats the change
    // event exactly like a user keystroke, then dispatch it.
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (!nativeSetter) return;
    nativeSetter.call(input, String(next));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const numeric = value === '' || value === undefined ? null : Number(value);
  const canDecrement =
    !disabled && !(typeof minNumber === 'number' && numeric !== null && numeric <= minNumber);
  const canIncrement =
    !disabled && !(typeof maxNumber === 'number' && numeric !== null && numeric >= maxNumber);

  // No backgrounds or divider borders: the buttons blend into the input's
  // own surface; only the chevrons gain a hover tint.
  const stepperButton =
    'flex w-8 shrink-0 cursor-pointer items-center justify-center self-stretch bg-transparent text-muted-foreground transition-colors hover:bg-black/5 hover:text-ink disabled:pointer-events-none disabled:opacity-40 dark:hover:bg-white/10 dark:hover:text-white';

  return (
    <div
      role="group"
      data-slot="number-input"
      className={cn(
        'flex min-w-0 items-stretch rounded-control border border-black/10 bg-white/80 focus-within:border-ink disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/10 dark:focus-within:border-white',
        className,
      )}
    >
      <Input
        ref={inputRef}
        type="number"
        variant="compact"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={onChange}
        className="min-w-0 flex-1 rounded-none border-0 bg-transparent px-4 py-2.5 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        {...props}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={decrementLabel}
        disabled={!canDecrement}
        onClick={() => nudge(-1)}
        className={stepperButton}
      >
        <Icon name="chevron-down" className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        aria-label={incrementLabel}
        disabled={!canIncrement}
        onClick={() => nudge(1)}
        className={cn(stepperButton, 'rounded-r-control')}
      >
        <Icon name="chevron-up" className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
