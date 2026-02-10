import { Injectable } from '@nestjs/common';
import { eq, and, desc, gte, lte, sql, count } from 'drizzle-orm';
import { pageActivityLogs } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreatePageActivityLogData {
  id: string;
  userId?: string | null;
  method: string;
  path: string;
  routeName?: string | null;
  statusCode: number;
  responseTime?: number | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  location?: string | null;
  referrer?: string | null;
  metadata?: any;
}

export interface QueryPageLogsFilters {
  userId?: string;
  path?: string;
  method?: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

@Injectable()
export class PageActivityLogRepository extends BaseRepository {
  /**
   * Create a new page activity log
   */
  async create(data: CreatePageActivityLogData) {
    await this.db.insert(pageActivityLogs).values({
      ...data,
      createdAt: new Date(),
    });
  }

  /**
   * Query page logs with filters
   */
  async query(filters: QueryPageLogsFilters) {
    const conditions = [];

    if (filters.userId) {
      conditions.push(eq(pageActivityLogs.userId, filters.userId));
    }
    if (filters.path) {
      conditions.push(sql`${pageActivityLogs.path} LIKE ${`%${filters.path}%`}`);
    }
    if (filters.method) {
      conditions.push(eq(pageActivityLogs.method, filters.method));
    }
    if (filters.startDate) {
      conditions.push(gte(pageActivityLogs.createdAt, filters.startDate));
    }
    if (filters.endDate) {
      conditions.push(lte(pageActivityLogs.createdAt, filters.endDate));
    }

    return await this.db
      .select()
      .from(pageActivityLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(pageActivityLogs.createdAt))
      .limit(filters.limit || 50)
      .offset(filters.offset || 0);
  }

  /**
   * Get page activity stats
   */
  async getStats(startDate?: Date, endDate?: Date) {
    const conditions = [];
    if (startDate) conditions.push(gte(pageActivityLogs.createdAt, startDate));
    if (endDate) conditions.push(lte(pageActivityLogs.createdAt, endDate));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Total visits
    const totalResult = await this.db
      .select({ count: count() })
      .from(pageActivityLogs)
      .where(whereClause);

    // Unique users
    const uniqueUsersResult = await this.db
      .select({ count: sql<number>`COUNT(DISTINCT ${pageActivityLogs.userId})` })
      .from(pageActivityLogs)
      .where(whereClause);

    // Average response time
    const avgResponseTime = await this.db
      .select({ avg: sql<number>`AVG(${pageActivityLogs.responseTime})` })
      .from(pageActivityLogs)
      .where(whereClause);

    // Top pages
    const topPages = await this.db
      .select({
        path: pageActivityLogs.path,
        count: count(),
      })
      .from(pageActivityLogs)
      .where(whereClause)
      .groupBy(pageActivityLogs.path)
      .orderBy(desc(count()))
      .limit(10);

    return {
      totalVisits: totalResult[0]?.count || 0,
      uniqueUsers: uniqueUsersResult[0]?.count || 0,
      avgResponseTime: Math.round(avgResponseTime[0]?.avg || 0),
      topPages,
    };
  }

  /**
   * Delete old logs
   */
  async deleteOlderThan(days: number) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    await this.db
      .delete(pageActivityLogs)
      .where(sql`${pageActivityLogs.createdAt} < ${cutoffDate.toISOString()}`);
  }
}

