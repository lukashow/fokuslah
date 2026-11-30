import { Injectable } from '@nestjs/common';
import { users } from '@fokuslah/db';
import { DatabaseProvider } from '../../../config/database';
import { eq } from 'drizzle-orm';

@Injectable()
export class UsersRepository {
  constructor(private readonly database: DatabaseProvider) {}

  async findById(id: string) {
    return this.database.db.query.users.findFirst({
      where: eq(users.id, id),
    });
  }
}
