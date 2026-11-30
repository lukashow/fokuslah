import { createDb, type DatabaseConnection } from '@fokuslah/db';
import { Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { API_ENV, type ApiEnv } from '../../config/env';

/** Consumers inject the Drizzle instance. Only its owning module closes the pool. */
export const DB = Symbol('DB');
const DB_CONNECTION = Symbol('DB_CONNECTION');

@Module({
  providers: [
    {
      provide: DB_CONNECTION,
      inject: [API_ENV],
      useFactory: (env: ApiEnv) => createDb(env.DATABASE_URL),
    },
    {
      provide: DB,
      inject: [DB_CONNECTION],
      useFactory: (connection: DatabaseConnection) => connection.db,
    },
  ],
  exports: [DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DB_CONNECTION) private readonly connection: DatabaseConnection) {}

  async onApplicationShutdown(): Promise<void> {
    await this.connection.close();
  }
}
