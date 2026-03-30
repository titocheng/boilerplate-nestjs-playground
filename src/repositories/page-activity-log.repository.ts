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
  
  /**
   * Get peak usage hours
   */
  async getPeakUsageHours(days: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    return await this.db
      .select({
        hour: sql<number>`EXTRACT(HOUR FROM ${pageActivityLogs.createdAt})`,
        errorCount: sql<number>`SUM(CASE WHEN ${pageActivityLogs.statusCode} >= 400 THEN 1 ELSE 0 END)`,
        successCount: sql<number>`SUM(CASE WHEN ${pageActivityLogs.statusCode} < 400 THEN 1 ELSE 0 END)`,
        totalCount: count(),
      })
      .from(pageActivityLogs)
      .where(gte(pageActivityLogs.createdAt, fromDate))
      .groupBy(sql`EXTRACT(HOUR FROM ${pageActivityLogs.createdAt})`)
      .orderBy(sql`EXTRACT(HOUR FROM ${pageActivityLogs.createdAt})`);
  }
  /**
   * Get page views by location
   */
  async getPageViewsByLocation(days: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    return await this.db
      .select({
        location: pageActivityLogs.location,
        visitCount: count(),
        uniqueUsers: sql<number>`COUNT(DISTINCT ${pageActivityLogs.userId})`,
      })
      .from(pageActivityLogs)
      .where(
        and(
          gte(pageActivityLogs.createdAt, fromDate),
          sql`${pageActivityLogs.location} IS NOT NULL`,
        ),
      )
      .groupBy(pageActivityLogs.location)
      .orderBy(desc(count()));
  }

  /**
   * Get user page journey
   */
  async getUserPageJourney(userId: string, days: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    return await this.db
      .select({
        sessionId: sql<string>`CONCAT(DATE(${pageActivityLogs.createdAt}), '_', ${pageActivityLogs.userId})`,
        startTime: sql<Date>`MIN(${pageActivityLogs.createdAt})`,
        endTime: sql<Date>`MAX(${pageActivityLogs.createdAt})`,
        pagesVisited: sql<string[]>`ARRAY_AGG(DISTINCT ${pageActivityLogs.path})`,
        actions: sql<string[]>`ARRAY_AGG(DISTINCT ${pageActivityLogs.method})`,
        visitCount: count(),
      })
      .from(pageActivityLogs)
      .where(
        and(
          eq(pageActivityLogs.userId, userId),
          gte(pageActivityLogs.createdAt, fromDate),
        ),
      )
      .groupBy(sql`DATE(${pageActivityLogs.createdAt})`, pageActivityLogs.userId)
      .orderBy(sql`DATE(${pageActivityLogs.createdAt})`);
  }

  /**
   * Get response time percentiles
   */
  async getResponseTimePercentiles(days: number): Promise<any> {
    try {
      console.log('PageActivityLogRepository.getResponseTimePercentiles called with:', { days });
      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - days);

      // Use a more compatible approach with raw SQL for PostgreSQL
      const result = await this.db.execute(sql`
        WITH response_times AS (
          SELECT response_time 
          FROM page_activity_logs 
          WHERE created_at >= ${fromDate} 
          AND response_time IS NOT NULL
        )
        SELECT 
          percentile_cont(0.5) WITHIN GROUP (ORDER BY response_time) as p50,
          percentile_cont(0.75) WITHIN GROUP (ORDER BY response_time) as p75,
          percentile_cont(0.9) WITHIN GROUP (ORDER BY response_time) as p90,
          percentile_cont(0.95) WITHIN GROUP (ORDER BY response_time) as p95,
          percentile_cont(0.99) WITHIN GROUP (ORDER BY response_time) as p99
        FROM response_times
      `);

      // Access the result correctly - Drizzle returns RowList which is array-like
      const percentiles = (result as any)[0] || {
        p50: 0,
        p75: 0,
        p90: 0,
        p95: 0,
        p99: 0,
      };

      console.log('Percentiles query result:', percentiles);
      return percentiles;
    } catch (error) {
      console.error('Error in getResponseTimePercentiles repository:', error);
      // Return default values if the query fails
      return {
        p50: 0,
        p75: 0,
        p90: 0,
        p95: 0,
        p99: 0,
      };
    }
  }

  /**
   * Get error rate analysis
   */
  async getErrorRateAnalysis(days: number): Promise<any> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    const whereClause = gte(pageActivityLogs.createdAt, fromDate);

    const [
      totalRequests,
      errorCount,
      errorsByPath,
      errorsByStatusCode,
    ] = await Promise.all([
      // Total requests
      this.db
        .select({ count: count() })
        .from(pageActivityLogs)
        .where(whereClause),

      // Error count (4xx and 5xx status codes)
      this.db
        .select({ count: count() })
        .from(pageActivityLogs)
        .where(
          and(
            whereClause,
            sql`${pageActivityLogs.statusCode} >= 400`,
          ),
        ),

      // Errors by path
      this.db
        .select({
          path: pageActivityLogs.path,
          errorCount: sql<number>`SUM(CASE WHEN ${pageActivityLogs.statusCode} >= 400 THEN 1 ELSE 0 END)`,
          successCount: sql<number>`SUM(CASE WHEN ${pageActivityLogs.statusCode} < 400 THEN 1 ELSE 0 END)`,
          totalCount: count(),
        })
        .from(pageActivityLogs)
        .where(whereClause)
        .groupBy(pageActivityLogs.path)
        .orderBy(desc(count()))
        .limit(20),

      // Errors by status code
      this.db
        .select({
          statusCode: pageActivityLogs.statusCode,
          count: count(),
        })
        .from(pageActivityLogs)
        .where(
          and(
            whereClause,
            sql`${pageActivityLogs.statusCode} >= 400`,
          ),
        )
        .groupBy(pageActivityLogs.statusCode)
        .orderBy(desc(count())),
    ]);

    const total = totalRequests[0]?.count || 0;
    const errors = errorCount[0]?.count || 0;
    const errorRate = total > 0 ? Number(((errors / total) * 100).toFixed(2)) : 0;

    // Calculate error rates by path
    const byPath = errorsByPath.map((row) => ({
      path: row.path,
      errorCount: Number(row.errorCount),
      successCount: Number(row.successCount),
      totalCount: Number(row.totalCount),
      errorRate: Number(row.totalCount) > 0 ? Number(((Number(row.errorCount) / Number(row.totalCount)) * 100).toFixed(2)) : 0,
    }));

    // Format status code distribution
    const byStatusCode = errorsByStatusCode.reduce((acc, row) => {
      acc[row.statusCode] = Number(row.count);
      return acc;
    }, {} as Record<string, number>);

    return {
      summary: {
        totalRequests: total,
        errorCount: errors,
        errorRate,
      },
      byPath,
      byStatusCode,
    };
  }

  /**
   * Get device analytics from user agents
   */
  async getDeviceAnalytics(days: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    return await this.db
      .select({
        userAgent: pageActivityLogs.userAgent,
        loginCount: count(),
        uniqueIps: sql<number>`COUNT(DISTINCT ${pageActivityLogs.ipAddress})`,
        locations: sql<string[]>`ARRAY_AGG(DISTINCT ${pageActivityLogs.location})`,
      })
      .from(pageActivityLogs)
      .where(
        and(
          gte(pageActivityLogs.createdAt, fromDate),
          sql`${pageActivityLogs.userAgent} IS NOT NULL`,
        ),
      )
      .groupBy(pageActivityLogs.userAgent)
      .orderBy(desc(count()))
      .limit(50);
  }

  /**
   * Get response time analysis by path
   */
  async getResponseTimeByPath(days: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    return await this.db
      .select({
        path: pageActivityLogs.path,
        avgResponseTime: sql<number>`AVG(${pageActivityLogs.responseTime})`,
        maxResponseTime: sql<number>`MAX(${pageActivityLogs.responseTime})`,
        requestCount: count(),
      })
      .from(pageActivityLogs)
      .where(
        and(
          gte(pageActivityLogs.createdAt, fromDate),
          sql`${pageActivityLogs.responseTime} IS NOT NULL`,
        ),
      )
      .groupBy(pageActivityLogs.path)
      .orderBy(desc(count()))
      .limit(20);
  }

  /**
   * Get weekly patterns (day of week)
   */
  async getWeeklyPatterns(days: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    return await this.db
      .select({
        day: sql<number>`EXTRACT(DOW FROM ${pageActivityLogs.createdAt})`,
        totalCount: count(),
        uniqueUsers: sql<number>`COUNT(DISTINCT ${pageActivityLogs.userId})`,
      })
      .from(pageActivityLogs)
      .where(gte(pageActivityLogs.createdAt, fromDate))
      .groupBy(sql`EXTRACT(DOW FROM ${pageActivityLogs.createdAt})`)
      .orderBy(sql`EXTRACT(DOW FROM ${pageActivityLogs.createdAt})`);
  }
}

