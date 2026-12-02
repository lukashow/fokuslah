'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CalibrationProfile,
  CreateCalibrationProfile,
  UpdateCalibrationProfile,
} from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { useAuthStore } from '@/providers/auth-provider';

export const profileKeys = {
  all: ['calibration-profiles'] as const,
  list: (owner: string) => [...profileKeys.all, 'list', owner] as const,
};

export function useCalibrationProfiles() {
  const owner = useAuthStore((s) => s.session?.userId) ?? '';
  return useQuery({
    queryKey: profileKeys.list(owner),
    enabled: Boolean(owner),
    queryFn: async ({ signal }): Promise<CalibrationProfile[]> => {
      const { data, error } = await api.GET('/calibration-profiles', { signal });
      if (error) throw error;
      return data as unknown as CalibrationProfile[];
    },
  });
}

export function useCreateCalibrationProfile() {
  const qc = useQueryClient();
  const owner = useAuthStore((s) => s.session?.userId) ?? '';
  return useMutation({
    mutationFn: async (input: CreateCalibrationProfile) => {
      const { data, error } = await api.POST('/calibration-profiles', {
        body: input as never,
      });
      if (error) throw error;
      return data as unknown as CalibrationProfile;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: profileKeys.list(owner) }),
  });
}

export function useUpdateCalibrationProfile() {
  const qc = useQueryClient();
  const owner = useAuthStore((s) => s.session?.userId) ?? '';
  return useMutation({
    mutationFn: async ({ id, ...input }: UpdateCalibrationProfile & { id: string }) => {
      const { data, error } = await api.PATCH('/calibration-profiles/{id}', {
        params: { path: { id } },
        body: input as never,
      });
      if (error) throw error;
      return data as unknown as CalibrationProfile;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: profileKeys.list(owner) }),
  });
}

export function useDeleteCalibrationProfile() {
  const qc = useQueryClient();
  const owner = useAuthStore((s) => s.session?.userId) ?? '';
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/calibration-profiles/{id}', {
        params: { path: { id } },
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: profileKeys.list(owner) }),
  });
}
