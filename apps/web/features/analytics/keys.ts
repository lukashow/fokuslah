/** Analytics query keys (frontend.md §3); shared with the realtime provider. */
export const analyticsKeys = {
  all: ['analytics'] as const,
  overviewRoot: ['analytics', 'overview'] as const,
  overview: (period: string, date?: string) =>
    ['analytics', 'overview', period, date ?? 'today'] as const,
  trendsRoot: ['analytics', 'trends'] as const,
  trends: (from: string, to: string, granularity: string) =>
    ['analytics', 'trends', from, to, granularity] as const,
  hoursRoot: ['analytics', 'hours'] as const,
  hours: (from: string, to: string) => ['analytics', 'hours', from, to] as const,
  distractionsRoot: ['analytics', 'distractions'] as const,
  distractions: (from: string, to: string) => ['analytics', 'distractions', from, to] as const,
  comparisonRoot: ['analytics', 'comparison'] as const,
  comparison: (period: string, date?: string) =>
    ['analytics', 'comparison', period, date ?? 'today'] as const,
  insightsRoot: ['analytics', 'insights'] as const,
  insights: (from: string, to: string) => ['analytics', 'insights', from, to] as const,
  tasksRoot: ['analytics', 'tasks'] as const,
  tasks: (from: string, to: string) => ['analytics', 'tasks', from, to] as const,
} as const;
