import {
  AuthHandoffExchangeSchema,
  AuthHandoffIssueResultSchema,
  AuthHandoffIssueSchema,
  AuthResultSchema,
  AuthSessionListSchema,
  ExtensionLoginTokenResponseSchema,
  SignInTokenIssueSchema,
  SignInTokenStatusSchema,
  FirebaseDeletionProofSchema,
  FirebaseExchangeSchema,
  FirebaseReauthSchema,
  FirebaseLinkStartSchema,
  FirebaseLinkCompleteSchema,
  FirebaseLinkMethodsSchema,
  FirebaseLinkAttemptSchema,
  ForgotPasswordSchema,
  LoginSchema,
  RefreshTokenSchema,
  RegisterSchema,
  ResetPasswordSchema,
  VerifyEmailSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export const FirebaseExchangeDto = Object.defineProperty(
  createZodDto(FirebaseExchangeSchema),
  'name',
  {
    value: 'FirebaseExchangeDto',
  },
);
export class FirebaseReauthDto extends createZodDto(FirebaseReauthSchema) {}
export class FirebaseDeletionProofDto extends createZodDto(FirebaseDeletionProofSchema) {}
export class AuthHandoffIssueDto extends createZodDto(AuthHandoffIssueSchema) {}
export class AuthHandoffIssueResultDto extends createZodDto(AuthHandoffIssueResultSchema) {}
export class AuthHandoffExchangeDto extends createZodDto(AuthHandoffExchangeSchema) {}
export class ExtensionLoginTokenResponseDto extends createZodDto(
  ExtensionLoginTokenResponseSchema,
) {}

export class FirebaseLinkStartDto extends createZodDto(FirebaseLinkStartSchema) {}
export class FirebaseLinkCompleteDto extends createZodDto(FirebaseLinkCompleteSchema) {}
export class FirebaseLinkMethodsDto extends createZodDto(FirebaseLinkMethodsSchema) {}
export class FirebaseLinkAttemptDto extends createZodDto(FirebaseLinkAttemptSchema) {}

export class RegisterDto extends createZodDto(RegisterSchema) {}
export class LoginDto extends createZodDto(LoginSchema) {}
export class RefreshTokenDto extends createZodDto(RefreshTokenSchema) {}
export class VerifyEmailDto extends createZodDto(VerifyEmailSchema) {}
export class ForgotPasswordDto extends createZodDto(ForgotPasswordSchema) {}
export class ResetPasswordDto extends createZodDto(ResetPasswordSchema) {}
export class AuthResultDto extends createZodDto(AuthResultSchema) {}
export class AuthSessionListDto extends createZodDto(AuthSessionListSchema) {}

export class SignInTokenIssueDto extends createZodDto(SignInTokenIssueSchema) {}
export class SignInTokenStatusDto extends createZodDto(SignInTokenStatusSchema) {}
