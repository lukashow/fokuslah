import { LoginInput, RegisterInput } from '@fokuslah/schemas';

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    name: string;
  };
}

export interface IAuthApi {
  login(body: LoginInput): Promise<AuthResponse>;
  register(body: RegisterInput): Promise<AuthResponse>;
  logout(): Promise<void>;
  refreshToken(token: string): Promise<{ accessToken: string }>;
}
