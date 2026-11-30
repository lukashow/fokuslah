import { Module } from '@nestjs/common';
import { DatabaseProvider } from '../../config/database';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UsersRepository } from './repository/users.repository';

@Module({
  controllers: [UsersController],
  providers: [DatabaseProvider, UsersService, UsersRepository],
  exports: [UsersService],
})
export class UsersModule {}
