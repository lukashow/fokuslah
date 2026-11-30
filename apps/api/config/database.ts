import { createDb, type Database } from '@fokuslah/db';
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { envConfig } from './env';

/** The application owns the pool; importing a module never opens a connection. */
@Injectable()
export class DatabaseProvider implements OnModuleDestroy {
  private readonly connection = createDb(envConfig.databaseUrl);
  readonly db: Database = this.connection.db;

  async onModuleDestroy(): Promise<void> {
    await this.connection.close();
  }
}
