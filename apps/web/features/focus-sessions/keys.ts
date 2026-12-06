/**
 * TanStack Query keys for focus sessions (frontend.md §3). Kept free of React so
 * the realtime provider can invalidate the same caches without importing hooks.
 */
export const focusSessionKeys = {
  all: ['focus-sessions'] as const,
  activeRoot: ['focus-sessions', 'active'] as const,
  active: (connectionId?: string) =>
    ['focus-sessions', 'active', connectionId ?? 'anonymous'] as const,
  detailRoot: ['focus-sessions', 'detail'] as const,
  detail: (id: string, connectionId?: string) =>
    ['focus-sessions', 'detail', id, connectionId ?? 'anonymous'] as const,
  summary: (id: string) => ['focus-sessions', 'summary', id] as const,
  aiSummary: (id: string) => ['focus-sessions', 'summary', id, 'ai'] as const,
  historyRoot: ['focus-sessions', 'history'] as const,
  history: (page: number, limit: number, status?: string) =>
    ['focus-sessions', 'history', page, limit, status ?? 'all'] as const,
  panelRoot: ['focus-sessions', 'panel'] as const,
  panel: (sessionId: string) => ['focus-sessions', 'panel', sessionId] as const,
} as const;
