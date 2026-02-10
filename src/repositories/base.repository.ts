import { Injectable } from '@nestjs/common';
import { DrizzleService } from '../drizzle/drizzle.service';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema';

/**
 * Base repository class that provides access to the Drizzle database instance.
 * All concrete repositories should extend this class to get database access.
 */
@Injectable()
export abstract class BaseRepository {
  protected readonly db: PostgresJsDatabase<typeof schema>;

  constructor(protected readonly drizzleService: DrizzleService) {
    this.db = drizzleService.db;
  }
}

