import { IAuthApi, AuthResponse } from '@fokuslah/contracts';
import { LoginInput, RegisterInput } from '@fokuslah/schemas';

export class FokuslahClient implements IAuthApi {
  constructor(private baseUrl: string = 'http://localhost:4000') {}

  async login(body: LoginInput): Promise<AuthResponse> {
    const res = await fetch(`${this.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('Login failed');
    return res.json();
  }

  async register(body: RegisterInput): Promise<AuthResponse> {
    const res = await fetch(`${this.baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('Registration failed');
    return res.json();
  }

  async logout(): Promise<void> {
    await fetch(`${this.baseUrl}/auth/logout`, { method: 'POST' });
  }

  async refreshToken(token: string): Promise<{ accessToken: string }> {
    const res = await fetch(`${this.baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: token }),
    });
    return res.json();
  }
}
