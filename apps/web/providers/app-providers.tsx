'use client';
import type { ReactNode } from 'react';
import type { Theme } from '@fokuslah/shared';
import { AuthProvider } from './auth-provider';
import { QueryProvider } from './query-provider';
import { RealtimeProvider } from './realtime-provider';
import { ThemeProvider } from './theme-provider';

export function AppProviders({
  children,
  initialTheme,
}: {
  children: ReactNode;
  initialTheme?: Theme;
}) {
  return (
    <QueryProvider>
      <AuthProvider>
        <RealtimeProvider>
          <ThemeProvider theme={initialTheme}>{children}</ThemeProvider>
        </RealtimeProvider>
      </AuthProvider>
    </QueryProvider>
  );
}
