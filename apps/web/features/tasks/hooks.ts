import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '@fokuslah/sdk';
import type {
  CreateTaskInput,
  PlannedTaskSuggestion,
  Task,
  TaskDetail,
  TaskFillResult,
  TaskFillRequest,
  TaskList,
  TaskListQuery,
  TaskPlan,
  UpdateTaskInput,
} from '@fokuslah/schemas';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';

export interface TaskQueryOptions {
  status?: TaskListQuery['status'];
  due?: TaskListQuery['due'];
  search?: string;
  page?: number;
  limit?: number;
}

export const taskKeys = {
  all: ['tasks'] as const,
  list: (options: TaskQueryOptions) => ['tasks', 'list', options] as const,
  detail: (id: string) => ['tasks', 'detail', id] as const,
};

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The tasks endpoint returned no content.');
  return data;
}

export function useTasksQuery(options: TaskQueryOptions | TaskListQuery['status'] = {}) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  const query = typeof options === 'string' ? { status: options } : options;
  return useQuery({
    enabled: Boolean(token),
    queryKey: taskKeys.list(query),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await api.GET('/tasks', {
        params: {
          query: {
            limit: query.limit ?? 100,
            page: query.page ?? 1,
            ...(query.status ? { status: query.status } : {}),
            ...(query.due ? { due: query.due } : {}),
            ...(query.search ? { search: query.search } : {}),
          },
        },
      });
      return unwrap(data, error) as unknown as TaskList;
    },
  });
}

/** FR-TLS-04: linked sessions, productive total and blocks for one task. */
export function useTaskDetailQuery(id: string | null) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token) && Boolean(id),
    queryKey: taskKeys.detail(id ?? 'none'),
    queryFn: async () => {
      const { data, error } = await api.GET('/tasks/{id}', {
        params: { path: { id: id ?? '' } },
      });
      return unwrap(data, error) as unknown as TaskDetail;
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

export function useFillTaskMutation() {
  return useMutation({
    mutationFn: async (input: TaskFillRequest) => {
      const { data, error } = await api.POST('/tasks/fill', { body: input });
      return unwrap(data, error) as unknown as TaskFillResult;
    },
  });
}

export function usePlanTasksMutation() {
  return useMutation({
    mutationFn: async ({
      files,
      context,
    }: {
      files: File[];
      context?: string;
    }): Promise<TaskPlan> => {
      const form = new FormData();
      for (const file of files) form.append('files', file, file.name);
      if (context?.trim()) form.append('context', context.trim());
      const { data, error } = await api.POST('/tasks/plan', {
        body: {
          files,
          ...(context?.trim() ? { context: context.trim() } : {}),
        },
        bodySerializer: () => form,
      });
      return unwrap(data, error) as unknown as TaskPlan;
    },
  });
}

export type PlannedTask = PlannedTaskSuggestion;

export function useDeleteTaskMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/tasks/{id}', { params: { path: { id } } });
      if (error) throw error;
    },
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: taskKeys.all });
      // Future task blocks are cancelled server-side; refresh the planner too.
      void queries.invalidateQueries({ queryKey: ['calendar'] });
    },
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
