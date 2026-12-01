import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '@fokuslah/sdk';
import type { CreateTaskInput, Task, TaskListQuery, UpdateTaskInput } from '@fokuslah/schemas';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';

export const taskKeys = {
  all: ['tasks'] as const,
  list: (status?: string) => ['tasks', 'list', status ?? 'open'] as const,
};

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The tasks endpoint returned no content.');
  return data;
}

export function useTasksQuery(status?: TaskListQuery['status']) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: taskKeys.list(status),
    queryFn: async () => {
      const { data, error } = await api.GET('/tasks', {
        params: { query: { limit: 100, ...(status ? { status } : {}) } },
      });
      return unwrap(data, error) as unknown as { items: Task[] };
    },
  });
}

export function useCreateTaskMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateTaskInput) => {
      const { data, error } = await api.POST('/tasks', { body: input });
      return unwrap(data, error) as unknown as Task;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: taskKeys.all }),
  });
}

export function useUpdateTaskMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdateTaskInput }) => {
      const { data, error } = await api.PATCH('/tasks/{id}', {
        params: { path: { id } },
        body: patch,
      });
      return unwrap(data, error) as unknown as Task;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: taskKeys.all }),
  });
}

export function useReorderTasksMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await api.POST('/tasks/reorder', { body: { ids } });
      if (error) throw error;
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: taskKeys.all }),
  });
}
