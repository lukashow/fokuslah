import {
  AuthResultSchema,
  AuthSessionListSchema,
  ForgotPasswordSchema,
  LoginSchema,
  RefreshTokenSchema,
  RegisterSchema,
  ResetPasswordSchema,
  VerifyEmailSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class RegisterDto extends createZodDto(RegisterSchema) {}
export class LoginDto extends createZodDto(LoginSchema) {}
export class RefreshTokenDto extends createZodDto(RefreshTokenSchema) {}
export class VerifyEmailDto extends createZodDto(VerifyEmailSchema) {}
export class ForgotPasswordDto extends createZodDto(ForgotPasswordSchema) {}
export class ResetPasswordDto extends createZodDto(ResetPasswordSchema) {}
export class AuthResultDto extends createZodDto(AuthResultSchema) {}
export class AuthSessionListDto extends createZodDto(AuthSessionListSchema) {}
