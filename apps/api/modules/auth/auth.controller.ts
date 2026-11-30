import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { LoginInput, RegisterInput } from '@fokuslah/schemas';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  @ApiOperation({ summary: 'Login user' })
  @ApiResponse({ status: 200, description: 'JWT Access and Refresh tokens' })
  async login(@Body() body: LoginDto) {
    return this.authService.login(body as LoginInput);
  }

  @Post('register')
  @ApiOperation({ summary: 'Register new user' })
  async register(@Body() body: any) {
    return this.authService.register(body as RegisterInput);
  }
}
