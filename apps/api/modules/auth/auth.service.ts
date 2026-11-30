import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { LoginInput, RegisterInput } from '@fokuslah/schemas';

@Injectable()
export class AuthService {
  constructor(private jwtService: JwtService) {}

  async login(input: LoginInput) {
    // Demo implementation
    const payload = { sub: 'usr_123', email: input.email, role: 'MEMBER' };
    return {
      accessToken: this.jwtService.sign(payload),
      refreshToken: 'mock_refresh_token',
      user: { id: 'usr_123', email: input.email, name: 'Fokus User' },
    };
  }

  async register(input: RegisterInput) {
    const payload = { sub: 'usr_123', email: input.email, role: 'MEMBER' };
    return {
      accessToken: this.jwtService.sign(payload),
      refreshToken: 'mock_refresh_token',
      user: { id: 'usr_123', email: input.email, name: input.name },
    };
  }
}
