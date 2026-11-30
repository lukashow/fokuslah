import { Icon } from '@iconify/react';
import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen">
      <header className="border-b px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-2 font-bold text-xl text-blue-600">
          <Icon icon="tabler:target-arrow" className="w-7 h-7" />
          <span>Fokuslah!</span>
        </div>
        <nav className="flex space-x-4">
          <Link href="/login" className="px-4 py-2 rounded-md hover:bg-slate-100 font-medium">
            Log in
          </Link>
          <Link
            href="/register"
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 font-medium"
          >
            Get Started
          </Link>
        </nav>
      </header>

      <main className="flex-1 container mx-auto px-6 py-16 flex flex-col items-center text-center">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-sm mb-6 border border-blue-200">
          <Icon icon="tabler:sparkles" className="w-4 h-4" />
          <span>Crafted by Stuck Queue Valley</span>
        </div>
        <h1 className="text-5xl font-extrabold tracking-tight max-w-3xl mb-6">
          Reclaim Your Focus. <br />
          <span className="text-blue-600">Conquer Distractions.</span>
        </h1>
        <p className="text-lg text-slate-600 max-w-2xl mb-10">
          Cross-platform focus tracking, Pomodoro flow timers, real-time team synchronization, and
          distraction blocking across browser and mobile.
        </p>
        <div className="flex gap-4">
          <Link
            href="/dashboard"
            className="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 flex items-center space-x-2"
          >
            <Icon icon="tabler:player-play" className="w-5 h-5" />
            <span>Open Dashboard</span>
          </Link>
          <Link
            href="/projects"
            className="px-6 py-3 border border-slate-300 rounded-lg font-semibold hover:bg-slate-50 flex items-center space-x-2"
          >
            <Icon icon="tabler:folder" className="w-5 h-5" />
            <span>Explore Projects</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
