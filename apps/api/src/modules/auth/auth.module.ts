import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { AuthTokenService } from './auth-token.service';
import { JwtService } from '@nestjs/jwt';
import { AuthMailer } from './auth-mailer.service';
import { AuthController } from './auth.controller';
import { Clock } from '../../common/clock/clock';

@Module({
  imports: [DatabaseModule, RedisModule],
  controllers: [AuthController],
  providers: [AuthRepository, AuthService, AuthTokenService, AuthMailer, Clock, JwtService],
  exports: [AuthService, AuthTokenService, AuthRepository],
})
export class AuthModule {}
