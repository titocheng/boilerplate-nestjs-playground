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
  async getStats(range: 'today' | 'week' | 'month' | 'quarter' | 'year') {
    const rangeInDays: Record<string, number> = {
      today: 1,
      week: 7,
      month: 30,
      quarter: 90,
      year: 365,
    };
  
    const days = rangeInDays[range] ?? 7;
  
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);
  
    const whereClause = gte(pageActivityLogs.createdAt, fromDate);
  
    const [
      totalResult,
      uniqueUsersResult,
      avgResponseTimeResult,
      topPages,
      trendResult
    ] = await Promise.all([
      // Total visits
      this.db
        .select({ count: count() })
        .from(pageActivityLogs)
        .where(whereClause),
  
      // Unique users
      this.db
        .select({
          count: sql<number>`COUNT(DISTINCT ${pageActivityLogs.userId})`,
        })
        .from(pageActivityLogs)
        .where(whereClause),
  
      // Average response time
      this.db
        .select({
          avg: sql<number>`AVG(${pageActivityLogs.responseTime})`,
        })
        .from(pageActivityLogs)
        .where(whereClause),
  
      // Top pages
      this.db
        .select({
          path: pageActivityLogs.path,
          count: count(),
        })
        .from(pageActivityLogs)
        .where(whereClause)
        .groupBy(pageActivityLogs.path)
        .orderBy(desc(count()))
        .limit(10),
  
      // 🔥 Visits per day (for chart)
      this.db
        .select({
          date: sql<string>`DATE(${pageActivityLogs.createdAt})`,
          count: count(),
        })
        .from(pageActivityLogs)
        .where(whereClause)
        .groupBy(sql`DATE(${pageActivityLogs.createdAt})`)
        .orderBy(sql`DATE(${pageActivityLogs.createdAt})`)
    ]);
  
    const totalVisits = totalResult[0]?.count ?? 0;
    const uniqueUsers = uniqueUsersResult[0]?.count ?? 0;
    const avgResponseTime = Math.round(avgResponseTimeResult[0]?.avg ?? 0);
  
    // 🔥 Prepare trend chart data (fill missing dates)
    const trendMap = new Map(
      trendResult.map((r) => [r.date, Number(r.count)])
    );
  
    const labels: string[] = [];
    const data: number[] = [];
  
    for (let i = days; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
  
      const formatted = d.toISOString().split('T')[0];
  
      labels.push(formatted);
      data.push(trendMap.get(formatted) ?? 0);
    }
  
    return {
      summary: {
        totalVisits,
        uniqueUsers,
        avgResponseTime,
      },
  
      topPages,
  
      trendChart: {
        labels,
        datasets: [
          {
            label: 'Total Visits',
            data,
          },
        ],
      },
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

