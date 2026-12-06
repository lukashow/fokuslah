import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '@fokuslah/sdk';
import type {
  AvailabilityWindow,
  CalendarEvent,
  CalendarView,
  CreateCalendarEventInput,
  CreateFixedBlockInput,
  CreateFlexibleBlockInput,
  CreateTaskBlockInput,
  FixedBlock,
  FixedCommitmentExtractionResponse,
  FlexibleBlock,
  FreeTimeResponse,
  ReplaceAvailabilityWindowsInput,
  TaskBlock,
  UpdateCalendarEventInput,
  UpdateFixedBlockInput,
  UpdateFlexibleBlockInput,
  UpdateTaskBlockInput,
} from '@fokuslah/schemas';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';

export const calendarKeys = {
  all: ['calendar'] as const,
  view: (from: string, to: string) => ['calendar', 'view', from, to] as const,
  freeTime: (from: string, to: string) => ['calendar', 'free-time', from, to] as const,
  availability: ['calendar', 'availability'] as const,
  fixed: ['calendar', 'fixed'] as const,
  flexible: ['calendar', 'flexible'] as const,
  countdowns: ['calendar', 'countdowns'] as const,
};

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The calendar endpoint returned no content.');
  return data;
}

export function useCalendarViewQuery(from: string, to: string) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token) && from <= to,
    queryKey: calendarKeys.view(from, to),
    queryFn: async () => {
      const { data, error } = await api.GET('/calendar', { params: { query: { from, to } } });
      return unwrap(data, error) as unknown as CalendarView;
    },
  });
}

export function useFreeTimeQuery(from: string, to: string) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token) && from <= to,
    queryKey: calendarKeys.freeTime(from, to),
    queryFn: async () => {
      const { data, error } = await api.GET('/calendar/free-time', {
        params: { query: { from, to } },
      });
      return unwrap(data, error) as unknown as FreeTimeResponse;
    },
  });
}

export function useAvailabilityQuery() {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: calendarKeys.availability,
    queryFn: async () => {
      const { data, error } = await api.GET('/availability-windows');
      return unwrap(data, error) as unknown as AvailabilityWindow[];
    },
  });
}

export function useReplaceAvailabilityMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (input: ReplaceAvailabilityWindowsInput) => {
      const { data, error } = await api.PUT('/availability-windows', { body: input });
      return unwrap(data, error) as unknown as AvailabilityWindow[];
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useFixedBlocksQuery() {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: calendarKeys.fixed,
    queryFn: async () => {
      const { data, error } = await api.GET('/fixed-blocks');
      return unwrap(data, error) as unknown as FixedBlock[];
    },
  });
}

export function useCreateFixedBlockMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateFixedBlockInput) => {
      const { data, error } = await api.POST('/fixed-blocks', { body: input });
      return unwrap(data, error) as unknown as FixedBlock;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useExtractFixedCommitmentsMutation() {
  return useMutation({
    mutationFn: async (files: File[]) => {
      const form = new FormData();
      for (const file of files) form.append('files', file, file.name);
      const { data, error } = await api.POST('/fixed-blocks/extract', {
        body: { files },
        bodySerializer: () => form,
      });
      return unwrap(data, error) as unknown as FixedCommitmentExtractionResponse;
    },
  });
}

export function useUpdateFixedBlockMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdateFixedBlockInput }) => {
      const { data, error } = await api.PATCH('/fixed-blocks/{id}', {
        params: { path: { id } },
        body: patch,
      });
      return unwrap(data, error) as unknown as FixedBlock;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useDeleteFixedBlockMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/fixed-blocks/{id}', { params: { path: { id } } });
      if (error) throw error;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useFlexibleBlocksQuery() {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: calendarKeys.flexible,
    queryFn: async () => {
      const { data, error } = await api.GET('/flexible-blocks');
      return unwrap(data, error) as unknown as FlexibleBlock[];
    },
  });
}

export function useCreateFlexibleBlockMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateFlexibleBlockInput) => {
      const { data, error } = await api.POST('/flexible-blocks', { body: input });
      return unwrap(data, error) as unknown as FlexibleBlock;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useUpdateFlexibleBlockMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdateFlexibleBlockInput }) => {
      const { data, error } = await api.PATCH('/flexible-blocks/{id}', {
        params: { path: { id } },
        body: patch,
      });
      return unwrap(data, error) as unknown as FlexibleBlock;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useDeleteFlexibleBlockMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/flexible-blocks/{id}', { params: { path: { id } } });
      if (error) throw error;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useCreateEventMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateCalendarEventInput) => {
      const { data, error } = await api.POST('/calendar-events', { body: input });
      return unwrap(data, error) as unknown as CalendarEvent;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useUpdateEventMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdateCalendarEventInput }) => {
      const { data, error } = await api.PATCH('/calendar-events/{id}', {
        params: { path: { id } },
        body: patch,
      });
      return unwrap(data, error) as unknown as CalendarEvent;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useDeleteEventMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/calendar-events/{id}', { params: { path: { id } } });
      if (error) throw error;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function usePlaceFlexibleMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, startsAt }: { id: string; startsAt: string }) => {
      const { data, error } = await api.PUT('/flexible-placements/{id}', {
        params: { path: { id } },
        body: { startsAt },
      });
      return unwrap(data, error);
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useCreateTaskBlockMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateTaskBlockInput) => {
      const { data, error } = await api.POST('/task-blocks', { body: input });
      return unwrap(data, error) as unknown as TaskBlock;
    },
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: calendarKeys.all });
      void queries.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

export function useUpdateTaskBlockMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdateTaskBlockInput }) => {
      const { data, error } = await api.PATCH('/task-blocks/{id}', {
        params: { path: { id } },
        body: patch,
      });
      return unwrap(data, error) as unknown as TaskBlock;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useDeleteTaskBlockMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/task-blocks/{id}', { params: { path: { id } } });
      if (error) throw error;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}
