import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '@fokuslah/sdk';
import type { ConsentType } from '@fokuslah/shared';
import type {
  Goals,
  Me,
  OnboardingStepInput,
  UpdateMeInput,
  UpdateUserPreferencesInput,
  UserPreferences,
} from '@fokuslah/schemas';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';

export const userKeys = {
  all: ['users'] as const,
  me: ['users', 'me'] as const,
  preferences: ['users', 'preferences'] as const,
  goals: ['users', 'goals'] as const,
};

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The users endpoint returned no content.');
  return data;
}

export function useMeQuery() {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: userKeys.me,
    queryFn: async () => {
      const { data, error } = await api.GET('/users/me', {});
      return unwrap(data, error) as unknown as Me;
    },
  });
}

export function usePreferencesQuery() {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: userKeys.preferences,
    queryFn: async () => {
      const { data, error } = await api.GET('/users/me/preferences', {});
      return unwrap(data, error) as unknown as UserPreferences;
    },
  });
}

export function useGoalsQuery() {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: userKeys.goals,
    queryFn: async () => {
      const { data, error } = await api.GET('/users/me/goals', {});
      return unwrap(data, error) as Goals;
    },
  });
}

export function useUpdateMeMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateMeInput) => {
      const { data, error } = await api.PATCH('/users/me', { body: input });
      return unwrap(data, error);
    },
    onSuccess: () => queries.invalidateQueries({ queryKey: userKeys.me }),
  });
}

export function useUpdatePreferencesMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (patch: UpdateUserPreferencesInput) => {
      const { data, error } = await api.PATCH('/users/me/preferences', { body: patch });
      return unwrap(data, error);
    },
    onSuccess: (data) => {
      queries.setQueryData(userKeys.preferences, data);
      void queries.invalidateQueries({ queryKey: userKeys.me });
    },
  });
}

export function useSetConsentMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (types: readonly ConsentType[]) => {
      for (const type of types) {
        const { error } = await api.POST('/users/me/consents', { body: { type } });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: userKeys.preferences });
    },
  });
}

export function useReplaceGoalsMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (goals: Goals) => {
      const { data, error } = await api.PUT('/users/me/goals', { body: goals });
      return unwrap(data, error);
    },
    onSuccess: (data) => {
      queries.setQueryData(userKeys.goals, data);
      void queries.invalidateQueries({ queryKey: userKeys.me });
      void queries.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useResetOnboardingMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await api.DELETE('/users/me/onboarding', {});
      return unwrap(data, error) as unknown as Me;
    },
    onSuccess: (data) => {
      queries.setQueryData(userKeys.me, data);
    },
  });
}

export function useOnboardingStepMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (input: OnboardingStepInput) => {
      const { data, error } = await api.PATCH('/users/me/onboarding', { body: input });
      return unwrap(data, error) as unknown as Me;
    },
    onSuccess: (data) => {
      queries.setQueryData(userKeys.me, data);
    },
  });
}
