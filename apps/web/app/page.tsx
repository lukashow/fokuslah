import Link from 'next/link';
import { Button, Icon } from '@fokuslah/ui';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b px-6 py-4">
        <div className="flex items-center space-x-2 text-xl font-bold text-primary">
          <Icon name="target-arrow" className="size-7" label="Fokuslah!" />
          <span>Fokuslah!</span>
        </div>
        <nav className="flex space-x-2">
          <Button asChild variant="ghost">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild>
            <Link href="/register">Get Started</Link>
          </Button>
        </nav>
      </header>

      <main className="container mx-auto flex flex-1 flex-col items-center px-6 py-16 text-center">
        <div className="mb-6 inline-flex items-center space-x-2 rounded-full border border-border bg-secondary px-3 py-1 text-sm text-secondary-foreground">
          <Icon name="sparkles" className="size-4" />
          <span>Crafted by Stuck Queue Valley</span>
        </div>
        <h1 className="mb-6 max-w-3xl text-5xl font-extrabold tracking-tight">
          Reclaim Your Focus. <br />
          <span className="text-primary">Conquer Distractions.</span>
        </h1>
        <p className="mb-10 max-w-2xl text-lg text-muted-foreground">
          Cross-platform focus tracking, Pomodoro flow timers, real-time team synchronization, and
          distraction blocking across browser and mobile.
        </p>
        <div className="flex gap-4">
          <Button asChild size="lg">
            <Link href="/dashboard">
              <Icon name="player-play" />
              <span>Open Dashboard</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/projects">
              <Icon name="folder" />
              <span>Explore Projects</span>
            </Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
