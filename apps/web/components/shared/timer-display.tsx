import { formatSecondsToTime } from '@fokuslah/shared';

export function TimerDisplay({ seconds }: { seconds: number }) {
  return (
    <div className="text-6xl font-mono font-bold tracking-tight text-blue-600">
      {formatSecondsToTime(seconds)}
    </div>
  );
}
