import { useMutation } from '@tanstack/react-query';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';
import { isApiError, type ApiError } from '@fokuslah/sdk';

export interface AuthMutationResult {
  accessToken: string;
  accessTokenExpiresAt: string;
  user: {
    id: string;
    status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'PENDING_DELETION';
    onboarding: { completed: boolean };
  };
}

/** Stores the returned session; the refresh token stays in the httpOnly cookie. */
function useSessionWriter() {
  const setSession = useAuthStore((state) => state.setSession);
  return (result: AuthMutationResult) =>
    setSession({
      accessToken: result.accessToken,
      accessTokenExpiresAt: result.accessTokenExpiresAt,
      userId: result.user.id,
    });
}

/** Unwraps openapi-fetch results: data on success, the thrown envelope on error. */
function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The auth endpoint returned no content.');
  return data;
}

/**
 * The error-code key relative to the `errors` namespace (error.code, never HTTP
 * status). Call with a translator scoped to `errors`.
 */
export function authErrorCode(error: unknown, fallback: string): string {
  if (isApiError(error)) return error.error.code;
  return fallback;
}

export function useRegisterMutation() {
  const persist = useSessionWriter();
  return useMutation({
    mutationFn: async (input: {
      email: string;
      displayName: string;
      password: string;
      acceptTerms: true;
      termsVersion: string;
    }) => {
      const { data, error } = await api.POST('/auth/register', {
        body: { ...input, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      });
      return unwrap(data, error);
    },
    onSuccess: persist,
  });
}

export function useLoginMutation() {
  const persist = useSessionWriter();
  return useMutation({
    mutationFn: async (input: { email: string; password: string }) => {
      const { data, error } = await api.POST('/auth/login', { body: input });
      return unwrap(data, error);
    },
    onSuccess: persist,
  });
}

export function useVerifyEmailMutation() {
  const persist = useSessionWriter();
  return useMutation({
    mutationFn: async (input: { token: string }) => {
      const { data, error } = await api.POST('/auth/verify-email', { body: input });
      return unwrap(data, error);
    },
    onSuccess: persist,
  });
}

export function useResendVerificationMutation() {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/auth/resend-verification', {});
      return unwrap(data, error);
    },
  });
}

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: async (input: { email: string }) => {
      const { error, response } = await api.POST('/auth/forgot-password', { body: input });
      if (!response.ok) throw error ?? new Error('Password reset request failed');
    },
  });
}

export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: async (input: { token: string; password: string }) => {
      const { error, response } = await api.POST('/auth/reset-password', { body: input });
      if (!response.ok) throw error ?? new Error('Password reset failed');
    },
  });
}

export function useLogoutMutation() {
  const clearSession = useAuthStore((state) => state.clearSession);
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/auth/logout', {});
      return unwrap(data, error);
    },
    onSuccess: clearSession,
  });
}
