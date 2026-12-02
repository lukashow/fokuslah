'use client';
import type { ReactNode } from 'react';
import { AuthProvider } from './auth-provider';
import { HabitReminderProvider } from '@/features/habits';
import { QueryProvider } from './query-provider';
import { RealtimeProvider } from './realtime-provider';
import { ThemeProvider } from './theme-provider';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <AuthProvider>
        <RealtimeProvider>
          <HabitReminderProvider>
            <ThemeProvider>{children}</ThemeProvider>
          </HabitReminderProvider>
        </RealtimeProvider>
      </AuthProvider>
    </QueryProvider>
  );
}
