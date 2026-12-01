import { useQuery } from '@tanstack/react-query';
import type { ApiError } from '@fokuslah/sdk';
import type {
  AnalyticsComparison,
  AnalyticsDistractions,
  AnalyticsHours,
  AnalyticsInsight,
  AnalyticsOverview,
  AnalyticsTasks,
  AnalyticsTrend,
} from '@fokuslah/schemas';
import type { GoalPeriod } from '@fokuslah/shared';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';
import { analyticsKeys } from './keys';

export { analyticsKeys };

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The analytics endpoint returned no content.');
  return data;
}

function useToken(): string | undefined {
  return useAuthStore(({ session }) => session?.accessToken);
}

export function useAnalyticsOverviewQuery(period: GoalPeriod, date?: string, enabled = true) {
  const token = useToken();
  return useQuery({
    enabled: Boolean(token) && enabled,
    queryKey: analyticsKeys.overview(period, date),
    queryFn: async () => {
      const { data, error } = await api.GET('/analytics/overview', {
        params: { query: { period, ...(date ? { date } : {}) } },
      });
      return unwrap(data, error) as unknown as AnalyticsOverview;
    },
  });
}

export function useAnalyticsTrendsQuery(
  from: string,
  to: string,
  granularity: 'DAY' | 'WEEK',
  enabled = true,
) {
  const token = useToken();
  return useQuery({
    enabled: Boolean(token) && enabled,
    queryKey: analyticsKeys.trends(from, to, granularity),
    queryFn: async () => {
      const { data, error } = await api.GET('/analytics/trends', {
        params: { query: { from, to, granularity } },
      });
      return unwrap(data, error) as unknown as AnalyticsTrend;
    },
  });
}

export function useAnalyticsHoursQuery(from: string, to: string, enabled = true) {
  const token = useToken();
  return useQuery({
    enabled: Boolean(token) && enabled,
    queryKey: analyticsKeys.hours(from, to),
    queryFn: async () => {
      const { data, error } = await api.GET('/analytics/hours', {
        params: { query: { from, to } },
      });
      return unwrap(data, error) as unknown as AnalyticsHours;
    },
  });
}

export function useAnalyticsDistractionsQuery(from: string, to: string, enabled = true) {
  const token = useToken();
  return useQuery({
    enabled: Boolean(token) && enabled,
    queryKey: analyticsKeys.distractions(from, to),
    queryFn: async () => {
      const { data, error } = await api.GET('/analytics/distractions', {
        params: { query: { from, to } },
      });
      return unwrap(data, error) as unknown as AnalyticsDistractions;
    },
  });
}

export function useAnalyticsComparisonQuery(
  period: GoalPeriod,
  date?: string,
  enabled = true,
) {
  const token = useToken();
  return useQuery({
    enabled: Boolean(token) && enabled,
    queryKey: analyticsKeys.comparison(period, date),
    queryFn: async () => {
      const { data, error } = await api.GET('/analytics/comparison', {
        params: { query: { period, ...(date ? { date } : {}) } },
      });
      return unwrap(data, error) as unknown as AnalyticsComparison;
    },
  });
}

export function useAnalyticsInsightsQuery(from: string, to: string, enabled = true) {
  const token = useToken();
  return useQuery({
    enabled: Boolean(token) && enabled,
    queryKey: analyticsKeys.insights(from, to),
    queryFn: async () => {
      const { data, error } = await api.GET('/analytics/insights', {
        params: { query: { from, to } },
      });
      return unwrap(data, error) as unknown as AnalyticsInsight[];
    },
  });
}

export function useAnalyticsTasksQuery(from: string, to: string, enabled = true) {
  const token = useToken();
  return useQuery({
    enabled: Boolean(token) && enabled,
    queryKey: analyticsKeys.tasks(from, to),
    queryFn: async () => {
      const { data, error } = await api.GET('/analytics/tasks', {
        params: { query: { from, to } },
      });
      return unwrap(data, error) as unknown as AnalyticsTasks;
    },
  });
}
