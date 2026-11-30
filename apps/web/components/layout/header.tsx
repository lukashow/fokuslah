import { Icon } from '@fokuslah/ui';

export function Header() {
  return (
    <header className="flex h-16 items-center justify-between border-b bg-background px-6">
      <div className="flex items-center gap-2 font-bold">
        <Icon name="target" className="size-6 text-primary" />
        <span>Fokuslah!</span>
      </div>
    </header>
  );
}
