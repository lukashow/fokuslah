import { Injectable } from '@nestjs/common';
import { db, users } from '@fokuslah/db';
import { eq } from 'drizzle-orm';

@Injectable()
export class UsersRepository {
  async findById(id: string) {
    return db.query.users.findFirst({
      where: eq(users.id, id),
    });
  }
}
