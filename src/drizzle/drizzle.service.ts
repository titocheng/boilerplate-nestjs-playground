import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from './schema';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const postgres = require('postgres');

@Injectable()
export class DrizzleService implements OnModuleInit, OnModuleDestroy {
  private connectionString: string;
  private client: ReturnType<typeof postgres>;
  public db: PostgresJsDatabase<typeof schema>;

  constructor(private configService: ConfigService) {
    this.connectionString = this.configService.get<string>('DATABASE_URL') || '';

    if (!this.connectionString) {
      throw new Error('DATABASE_URL is not set');
    }

    this.client = postgres(this.connectionString, {
      max: 10,
    });

    this.db = drizzle(this.client, { schema });
  }

  async onModuleInit() {
    // Connection is established lazily, no explicit connect needed
  }

  async onModuleDestroy() {
    await this.client.end();
  }
}
