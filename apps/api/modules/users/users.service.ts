import { Injectable } from '@nestjs/common';
import { UsersRepository } from './repository/users.repository';

@Injectable()
export class UsersService {
  constructor(private usersRepo: UsersRepository) {}

  async getProfile(userId: string) {
    return {
      id: userId,
      email: 'user@fokuslah.dev',
      name: 'Fokus User',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
