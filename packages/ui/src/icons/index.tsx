import { Icon } from '@iconify/react';
import React from 'react';

export function FocusIcon({ className }: { className?: string }) {
  return <Icon icon="tabler:target-arrow" className={className} />;
}

export function TimerIcon({ className }: { className?: string }) {
  return <Icon icon="tabler:clock-hour-4" className={className} />;
}

export function TeamIcon({ className }: { className?: string }) {
  return <Icon icon="tabler:users-group" className={className} />;
}
