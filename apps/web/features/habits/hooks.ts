import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '@fokuslah/sdk';
import type {
  CreateHabitCheckInInput,
  CreateHabitInput,
  HabitCheckIn,
  HabitPlan,
  HabitWithStats,
  UpdateHabitInput,
} from '@fokuslah/schemas';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';
import { habitKeys } from './keys';

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The habits endpoint returned no content.');
  return data;
}

export function useHabitsQuery(includeArchived = false) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: habitKeys.list(includeArchived),
    queryFn: async () => {
      const { data, error } = await api.GET('/habits', {
        params: {
          query: includeArchived ? { includeArchived: 'true' } : {},
        },
      });
      return unwrap(data, error) as unknown as HabitWithStats[];
    },
  });
}

export function useHabitCheckInsQuery(id: string | null, from: string, to: string) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token) && Boolean(id),
    queryKey: habitKeys.checkIns(id ?? 'none', from, to),
    queryFn: async () => {
      const { data, error } = await api.GET('/habits/{id}/check-ins', {
        params: { path: { id: id ?? '' }, query: { from, to } },
      });
      return unwrap(data, error) as unknown as HabitCheckIn[];
    },
  });
}

function useInvalidateHabits() {
  const queries = useQueryClient();
  return () => {
    void queries.invalidateQueries({ queryKey: habitKeys.all });
    // Water-habit check-ins also write HydrationLog rows (FR-TLS-22).
    void queries.invalidateQueries({ queryKey: ['hydration'] });
  };
}

export function useCreateHabitMutation() {
  const invalidate = useInvalidateHabits();
  return useMutation({
    mutationFn: async (input: CreateHabitInput) => {
      const { data, error } = await api.POST('/habits', { body: input });
      return unwrap(data, error) as unknown as HabitWithStats;
    },
    onSuccess: invalidate,
  });
}

export function useUpdateHabitMutation() {
  const invalidate = useInvalidateHabits();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdateHabitInput }) => {
      const { data, error } = await api.PATCH('/habits/{id}', {
        params: { path: { id } },
        body: patch,
      });
      return unwrap(data, error) as unknown as HabitWithStats;
    },
    onSuccess: invalidate,
  });
}

export function useHabitPlanMutation() {
  return useMutation({
    mutationFn: async (target: string) => {
      const { data, error } = await api.POST('/habits/plan', { body: { target } });
      return unwrap(data, error) as unknown as HabitPlan;
    },
  });
}

export function useDeleteHabitMutation() {
  const invalidate = useInvalidateHabits();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/habits/{id}', { params: { path: { id } } });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useAddHabitCheckInMutation() {
  const invalidate = useInvalidateHabits();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input?: CreateHabitCheckInInput }) => {
      const { data, error } = await api.POST('/habits/{id}/check-ins', {
        params: { path: { id } },
        body: input ?? {},
      });
      return unwrap(data, error) as unknown as HabitWithStats;
    },
    onSuccess: invalidate,
  });
}

export function useRemoveHabitCheckInMutation() {
  const invalidate = useInvalidateHabits();
  return useMutation({
    mutationFn: async ({ id, localDate }: { id: string; localDate: string }) => {
      const { data, error } = await api.DELETE('/habits/{id}/check-ins/{date}', {
        params: { path: { id, date: localDate } },
      });
      return unwrap(data, error) as unknown as HabitWithStats;
    },
    onSuccess: invalidate,
  });
}
