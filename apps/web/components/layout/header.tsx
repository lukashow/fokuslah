import { Icon } from '@fokuslah/ui';

export function Header() {
  return (
    <header className="h-16 border-b flex items-center justify-between px-6 bg-white">
      <div className="font-bold flex items-center gap-2">
        <Icon name="target" className="w-6 h-6 text-blue-600" />
        <span>Fokuslah!</span>
      </div>
    </header>
  );
}
