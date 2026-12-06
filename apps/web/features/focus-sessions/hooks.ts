import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { isApiError, type ApiError } from '@fokuslah/sdk';
import type {
  ActiveFocusSession,
  EndFocusSessionInput,
  FocusSessionDetail,
  FocusSessionList,
  FocusSessionState,
  PickSessionTasksResult,
  SessionAiSummary,
  SessionDraft,
  SessionSummary,
  SessionTaskPanel,
  StartFocusSessionInput,
  Task,
} from '@fokuslah/schemas';
import type { SessionStatus } from '@fokuslah/shared';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';
import { focusSessionKeys } from './keys';

export { focusSessionKeys };

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) {
    throw new Error('The focus session endpoint returned no content.');
  }
  return data;
}

/** Typed error code for the `errors.<CODE>` catalog, with a generic fallback. */
export function sessionErrorCode(error: unknown, fallback = 'GENERIC'): string {
  return isApiError(error) ? error.error.code : fallback;
}

function publishState(queries: QueryClient, state: FocusSessionState) {
  queries.setQueriesData<FocusSessionDetail>(
    { queryKey: focusSessionKeys.detailRoot },
    (current) => (current?.session.id === state.id ? { ...current, session: state } : current),
  );
  queries.setQueriesData<ActiveFocusSession>(
    { queryKey: focusSessionKeys.activeRoot },
    (current) => {
      if (current?.session?.id !== state.id) return current;
      // An ended session must never linger in the "active" cache: the setup
      // screen would keep offering to continue a session that no longer exists.
      return state.status === 'ACTIVE' ? { ...current, session: state } : { session: null };
    },
  );
  void queries.invalidateQueries({ queryKey: focusSessionKeys.panelRoot });
  void queries.invalidateQueries({ queryKey: ['tasks'] });
}

function useStateToken(): string | undefined {
  return useAuthStore(({ session }) => session?.accessToken);
}

export function useActiveFocusSessionQuery(connectionId?: string) {
  const token = useStateToken();
  return useQuery({
    enabled: Boolean(token),
    queryKey: focusSessionKeys.active(connectionId),
    queryFn: async () => {
      const { data, error } = await api.GET('/focus-sessions/active', {
        params: { query: connectionId ? { connectionId } : {} },
      });
      return unwrap(data, error) as unknown as ActiveFocusSession;
    },
  });
}

export function useFocusSessionQuery(id: string, connectionId?: string) {
  const token = useStateToken();
  return useQuery({
    enabled: Boolean(token) && Boolean(id),
    queryKey: focusSessionKeys.detail(id, connectionId),
    queryFn: async () => {
      const { data, error } = await api.GET('/focus-sessions/{id}', {
        params: { path: { id }, query: connectionId ? { connectionId } : {} },
      });
      return unwrap(data, error) as unknown as FocusSessionDetail;
    },
  });
}

export function useFocusSessionSummaryQuery(id: string) {
  const token = useStateToken();
  return useQuery({
    enabled: Boolean(token) && Boolean(id),
    queryKey: focusSessionKeys.summary(id),
    queryFn: async () => {
      const { data, error } = await api.GET('/focus-sessions/{id}/summary', {
        params: { path: { id } },
      });
      return unwrap(data, error) as unknown as SessionSummary;
    },
  });
}

export function useSessionAiSummaryQuery(id: string, enabled = true) {
  const token = useStateToken();
  return useQuery({
    enabled: Boolean(token) && Boolean(id) && enabled,
    queryKey: focusSessionKeys.aiSummary(id),
    queryFn: async () => {
      const { data, error } = await api.POST('/focus-sessions/{id}/ai-summary', {
        params: { path: { id } },
      });
      return unwrap(data, error) as unknown as SessionAiSummary;
    },
  });
}

export function useFocusSessionHistoryQuery(page = 1, limit = 20, status?: SessionStatus) {
  const token = useStateToken();
  return useQuery({
    enabled: Boolean(token),
    queryKey: focusSessionKeys.history(page, limit, status),
    queryFn: async () => {
      const { data, error } = await api.GET('/focus-sessions', {
        params: { query: { page, limit, ...(status ? { status } : {}) } },
      });
      return unwrap(data, error) as unknown as FocusSessionList;
    },
  });
}

export function useSessionTaskPanelQuery(sessionId: string, enabled = true) {
  const token = useStateToken();
  return useQuery({
    enabled: Boolean(token) && Boolean(sessionId) && enabled,
    queryKey: focusSessionKeys.panel(sessionId),
    queryFn: async () => {
      const { data, error } = await api.GET('/tasks/panel', {
        params: { query: { sessionId } },
      });
      return unwrap(data, error) as unknown as SessionTaskPanel;
    },
  });
}

export function useGenerateSessionDraftMutation() {
  return useMutation({
    mutationFn: async (taskIds: string[]) => {
      const { data, error } = await api.POST('/focus-sessions/generate', {
        body: { taskIds },
      });
      return unwrap(data, error) as unknown as SessionDraft;
    },
  });
}

export function usePickSessionTasksMutation() {
  return useMutation({
    mutationFn: async (taskIds: string[]) => {
      const { data, error } = await api.POST('/focus-sessions/pick-tasks', {
        body: { taskIds },
      });
      return unwrap(data, error) as unknown as PickSessionTasksResult;
    },
  });
}

export function useStartFocusSessionMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (input: StartFocusSessionInput) => {
      const { data, error } = await api.POST('/focus-sessions', { body: input });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => {
      publishState(queries, state);
      void queries.invalidateQueries({ queryKey: focusSessionKeys.historyRoot });
    },
  });
}

interface SessionCommandVars {
  id: string;
  connectionId?: string;
}

export function usePauseFocusSessionMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, connectionId }: SessionCommandVars) => {
      const { data, error } = await api.POST('/focus-sessions/{id}/pause', {
        params: { path: { id }, query: connectionId ? { connectionId } : {} },
      });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => publishState(queries, state),
  });
}

export function useResumeFocusSessionMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, connectionId }: SessionCommandVars) => {
      const { data, error } = await api.POST('/focus-sessions/{id}/resume', {
        params: { path: { id }, query: connectionId ? { connectionId } : {} },
      });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => publishState(queries, state),
  });
}

export function useExtendFocusSessionMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      minutes,
      connectionId,
    }: SessionCommandVars & { minutes: 5 | 10 | 15 }) => {
      const { data, error } = await api.POST('/focus-sessions/{id}/extend', {
        params: { path: { id }, query: connectionId ? { connectionId } : {} },
        body: { minutes },
      });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => publishState(queries, state),
  });
}

export function useAdvanceFocusSessionMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      expectedPhase,
      expectedCycle,
      connectionId,
    }: SessionCommandVars & { expectedPhase: string; expectedCycle: number }) => {
      const { data, error } = await api.POST('/focus-sessions/{id}/advance', {
        params: { path: { id } },
        body: {
          expectedPhase: expectedPhase as 'FOCUS' | 'SHORT_BREAK' | 'LONG_BREAK',
          expectedCycle,
          ...(connectionId ? { connectionId } : {}),
        },
      });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => publishState(queries, state),
  });
}

export function useSkipBreakMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, connectionId }: SessionCommandVars) => {
      const { data, error } = await api.POST('/focus-sessions/{id}/skip-break', {
        params: { path: { id }, query: connectionId ? { connectionId } : {} },
      });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => publishState(queries, state),
  });
}

export function useEndFocusSessionMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      connectionId,
      abortReasonText,
    }: SessionCommandVars & EndFocusSessionInput) => {
      const { data, error } = await api.POST('/focus-sessions/{id}/end', {
        params: { path: { id }, query: connectionId ? { connectionId } : {} },
        body: abortReasonText ? { abortReasonText } : {},
      });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => {
      publishState(queries, state);
      // The realtime `session:ended` event may arrive after the client already
      // navigated back; refetch the active slot instead of trusting the cache.
      void queries.invalidateQueries({ queryKey: focusSessionKeys.activeRoot });
      void queries.invalidateQueries({ queryKey: focusSessionKeys.historyRoot });
    },
  });
}

export function useSetSessionTasksMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      taskIds,
      currentTaskId,
      connectionId,
    }: SessionCommandVars & { taskIds: string[]; currentTaskId: string | null }) => {
      if (!connectionId) throw new Error('The realtime connection is required.');
      const { data, error } = await api.PUT('/focus-sessions/{id}/tasks', {
        params: { path: { id }, query: { connectionId } },
        body: { taskIds, currentTaskId },
      });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => publishState(queries, state),
  });
}

export function useSetCurrentTaskMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, taskId, connectionId }: SessionCommandVars & { taskId: string }) => {
      const { data, error } = await api.POST('/focus-sessions/{id}/current-task', {
        params: { path: { id }, query: connectionId ? { connectionId } : {} },
        body: { taskId },
      });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => publishState(queries, state),
  });
}

export function useClaimHostMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, connectionId }: { id: string; connectionId: string }) => {
      const { data, error } = await api.POST('/focus-sessions/{id}/claim-host', {
        params: { path: { id } },
        body: { connectionId },
      });
      return unwrap(data, error) as unknown as FocusSessionState;
    },
    onSuccess: (state) => publishState(queries, state),
  });
}

/** BR-SES-21: completing a task never touches the session itself. */
export function useCompleteTaskMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await api.PATCH('/tasks/{id}', {
        params: { path: { id } },
        body: { status: 'DONE' },
      });
      return unwrap(data, error) as unknown as Task;
    },
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: ['tasks'] });
      void queries.invalidateQueries({ queryKey: focusSessionKeys.panelRoot });
    },
  });
}

export function useQuickAddSessionTaskMutation(sessionId: string) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (title: string) => {
      const { data, error } = await api.POST('/tasks', {
        body: { title, createdInSessionId: sessionId },
      });
      return unwrap(data, error) as unknown as Task;
    },
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: ['tasks'] });
      void queries.invalidateQueries({ queryKey: focusSessionKeys.panelRoot });
    },
  });
}
