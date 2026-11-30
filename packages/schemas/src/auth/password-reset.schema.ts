import { z } from 'zod';

export const VerifyEmailSchema = z.object({
  token: z.string().min(1),
});

export type VerifyEmailInput = z.infer<typeof VerifyEmailSchema>;

export const ForgotPasswordSchema = z.object({
  email: z.email().max(254),
});

export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;
