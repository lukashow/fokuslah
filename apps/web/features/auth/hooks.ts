import { useMutation } from '@tanstack/react-query';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';
import { isApiError } from '@fokuslah/sdk';

export interface AuthMutationResult {
  accessToken: string;
  accessTokenExpiresAt: string;
  user: {
    id: string;
    status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'PENDING_DELETION';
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

/** Human-readable branch point for `error.code` (errors.AUTH_*, never HTTP status). */
export function authErrorCode(error: unknown, fallback: string): string {
  if (isApiError(error)) return `errors.${error.error.code}`;
  return `errors.${fallback}`;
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
      const { data, error } = await api.auth.register.post({
        ...input,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: persist,
  });
}

export function useLoginMutation() {
  const persist = useSessionWriter();
  return useMutation({
    mutationFn: async (input: { email: string; password: string }) => {
      const { data, error } = await api.auth.login.post(input);
      if (error) throw error;
      return data;
    },
    onSuccess: persist,
  });
}

export function useVerifyEmailMutation() {
  const persist = useSessionWriter();
  return useMutation({
    mutationFn: async (input: { token: string }) => {
      const { data, error } = await api.auth.verifyEmail.post(input);
      if (error) throw error;
      return data;
    },
    onSuccess: persist,
  });
}

export function useResendVerificationMutation() {
  return useMutation({
    mutationFn: async () => {
      const { error } = await api.auth.resendVerification.post();
      if (error) throw error;
    },
  });
}

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: async (input: { email: string }) => {
      const { error } = await api.auth.forgotPassword.post(input);
      if (error) throw error;
    },
  });
}

export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: async (input: { token: string; password: string }) => {
      const { error } = await api.auth.resetPassword.post(input);
      if (error) throw error;
    },
  });
}

export function useLogoutMutation() {
  const clearSession = useAuthStore((state) => state.clearSession);
  return useMutation({
    mutationFn: async () => {
      const { error } = await api.auth.logout.post();
      if (error) throw error;
    },
    onSuccess: clearSession,
  });
}
