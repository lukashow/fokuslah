export const hydrationKeys = {
  all: ['hydration'] as const,
  summary: (date: string) => ['hydration', 'summary', date] as const,
};
