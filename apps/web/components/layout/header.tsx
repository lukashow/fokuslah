import { Icon } from '@iconify/react';

export function Header() {
  return (
    <header className="h-16 border-b flex items-center justify-between px-6 bg-white">
      <div className="font-bold flex items-center gap-2">
        <Icon icon="tabler:target" className="w-6 h-6 text-blue-600" />
        <span>Fokuslah!</span>
      </div>
    </header>
  );
}
