import { Injectable } from '@nestjs/common';
import { eq, and, desc, gte, lte, sql, count, isNotNull } from 'drizzle-orm';
import { authActivityLogs, AuthActivityEvent, AuthActivityStatus } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreateAuthActivityLogData {
  id: string;
  userId?: string | null;
  username: string;
  eventType: AuthActivityEvent;
  loginType?: string | null;
  status: AuthActivityStatus;
  attempts?: number;
  ipAddress?: string | null;
  userAgent?: string | null;
  location?: string | null;
  metadata?: any;
}

export interface QueryAuthLogsFilters {
  userId?: string;
  eventType?: string;
  status?: string;
  ipAddress?: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

@Injectable()
export class AuthActivityLogRepository extends BaseRepository {
  /**
   * Create a new auth activity log
   */
  async create(data: CreateAuthActivityLogData) {
    await this.db.insert(authActivityLogs).values({
      ...data,
      attempts: data.attempts || 1,
      createdAt: new Date(),
    });
  }

  /**
   * Query auth logs with filters
   */
  async query(filters: QueryAuthLogsFilters) {
    const conditions = [];

    if (filters.userId) {
      conditions.push(eq(authActivityLogs.userId, filters.userId));
    }
    if (filters.eventType) {
      conditions.push(eq(authActivityLogs.eventType, filters.eventType as any));
    }
    if (filters.status) {
      conditions.push(eq(authActivityLogs.status, filters.status as any));
    }
    if (filters.ipAddress) {
      conditions.push(eq(authActivityLogs.ipAddress, filters.ipAddress));
    }
    if (filters.startDate) {
      conditions.push(gte(authActivityLogs.createdAt, filters.startDate));
    }
    if (filters.endDate) {
      conditions.push(lte(authActivityLogs.createdAt, filters.endDate));
    }

    return await this.db
      .select()
      .from(authActivityLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(authActivityLogs.createdAt))
      .limit(filters.limit || 50)
      .offset(filters.offset || 0);
  }

  /**
   * Calculate failed login attempts within time window
   */
  async countFailedAttempts(ipAddress: string, username: string, minutesAgo: number = 15) {
    const timeAgo = new Date(Date.now() - minutesAgo * 60 * 1000);

    const result = await this.db
      .select({ count: count() })
      .from(authActivityLogs)
      .where(
        and(
          eq(authActivityLogs.status, 'failure'),
          gte(authActivityLogs.createdAt, timeAgo),
          sql`(${authActivityLogs.ipAddress} = ${ipAddress} OR ${authActivityLogs.username} = ${username})`,
        ),
      );

    return result[0]?.count || 0;
  }

  /**
   * Get auth activity stats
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
  
    const whereClause = gte(authActivityLogs.createdAt, fromDate);
  
    const [
      totalResult,
      successResult,
      failureResult,
      trendResult
    ] = await Promise.all([
      // Total
      this.db
        .select({ count: count() })
        .from(authActivityLogs)
        .where(whereClause),
  
      // Success
      this.db
        .select({ count: count() })
        .from(authActivityLogs)
        .where(and(eq(authActivityLogs.status, 'success'), whereClause)),
  
      // Failure
      this.db
        .select({ count: count() })
        .from(authActivityLogs)
        .where(and(eq(authActivityLogs.status, 'failure'), whereClause)),
  
      // Logs per day
      this.db
        .select({
          date: sql<string>`DATE(${authActivityLogs.createdAt})`,
          count: count(),
        })
        .from(authActivityLogs)
        .where(whereClause)
        .groupBy(sql`DATE(${authActivityLogs.createdAt})`)
        .orderBy(sql`DATE(${authActivityLogs.createdAt})`)
    ]);
  
    const total = totalResult[0]?.count ?? 0;
    const successful = successResult[0]?.count ?? 0;
    const failed = failureResult[0]?.count ?? 0;
  
    const successRate =
      total > 0 ? Number(((successful / total) * 100).toFixed(2)) : 0;
  
    const failureRate =
      total > 0 ? Number(((failed / total) * 100).toFixed(2)) : 0;
  
    // 🔥 Prepare chart data (fill missing dates)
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
        total,
        successful,
        failed,
        successRate,
        failureRate,
      },
  
      trendChart: {
        labels,
        datasets: [
          {
            label: 'Total Logs',
            data,
          },
        ],
      },
    };
  }
  
  

  /**
   * Get suspicious logs (high failed attempts)
   */
  async getSuspiciousLogs(threshold: number = 3) {
    return await this.db
      .select()
      .from(authActivityLogs)
      .where(
        and(
          eq(authActivityLogs.status, 'failure'),
          sql`${authActivityLogs.attempts} >= ${threshold}`,
        ),
      )
      .orderBy(desc(authActivityLogs.createdAt))
      .limit(100);
  }

  /**
   * Delete old logs
   */
  async deleteOlderThan(days: number) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    await this.db
      .delete(authActivityLogs)
      .where(sql`${authActivityLogs.createdAt} < ${cutoffDate.toISOString()}`);
  }
  /**
   * Get daily active users for the last N days
   */
  async getDailyActiveUsers(days: number): Promise<number> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    const result = await this.db
      .select({
        count: sql<number>`COUNT(DISTINCT ${authActivityLogs.userId})`,
      })
      .from(authActivityLogs)
      .where(
        and(
          gte(authActivityLogs.createdAt, fromDate),
          eq(authActivityLogs.status, 'success'),
          sql`${authActivityLogs.userId} IS NOT NULL`,
        ),
      );

    return result[0]?.count || 0;
  }

  /**
   * Get weekly active users for the last N weeks
   */
  async getWeeklyActiveUsers(weeks: number): Promise<number> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - weeks * 7);

    const result = await this.db
      .select({
        count: sql<number>`COUNT(DISTINCT ${authActivityLogs.userId})`,
      })
      .from(authActivityLogs)
      .where(
        and(
          gte(authActivityLogs.createdAt, fromDate),
          eq(authActivityLogs.status, 'success'),
          sql`${authActivityLogs.userId} IS NOT NULL`,
        ),
      );

    return result[0]?.count || 0;
  }

  /**
   * Get most active users by login count
   */
  async getMostActiveUsers(limit: number, days: number): Promise<any[]> {
    try {
      console.log('AuthActivityLogRepository.getMostActiveUsers called with:', { limit, days });
      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - days);
      console.log('Calculated fromDate:', fromDate);

      const result = await this.db
        .select({
          userId: authActivityLogs.userId,
          username: authActivityLogs.username,
          loginCount: sql<number>`COUNT(*)`,
          lastActive: sql<Date>`MAX(${authActivityLogs.createdAt})`,
        })
        .from(authActivityLogs)
        .where(
          and(
            gte(authActivityLogs.createdAt, fromDate),
            eq(authActivityLogs.status, 'success'),
            sql`${authActivityLogs.userId} IS NOT NULL`,
          ),
        )
        .groupBy(authActivityLogs.userId, authActivityLogs.username)
        .orderBy(desc(sql`COUNT(*)`))
        .limit(limit);
      
      console.log('Repository query result:', result);
      return result;
    } catch (error) {
      console.error('Error in getMostActiveUsers repository:', error);
      throw error;
    }
  }

  /**
   * Get user engagement metrics
   */
  async getUserEngagementMetrics(days: number): Promise<any> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    const [
      totalUsers,
      returningUsers,
      avgSessionsResult,
      avgSessionDurationResult,
    ] = await Promise.all([
      // Total unique users
      this.db
        .select({
          count: sql<number>`COUNT(DISTINCT ${authActivityLogs.userId})`,
        })
        .from(authActivityLogs)
        .where(
          and(
            gte(authActivityLogs.createdAt, fromDate),
            eq(authActivityLogs.status, 'success'),
            sql`${authActivityLogs.userId} IS NOT NULL`,
          ),
        ),

      // Returning users (users with multiple login days)
      this.db
        .select({
          count: sql<number>`COUNT(DISTINCT user_sessions.userId)`,
        })
        .from(
          sql`(SELECT ${authActivityLogs.userId}, DATE(${authActivityLogs.createdAt}) as login_date
               FROM ${authActivityLogs}
               WHERE ${authActivityLogs.createdAt} >= ${fromDate.toISOString()}
               AND ${authActivityLogs.status} = 'success'
               AND ${authActivityLogs.userId} IS NOT NULL
               GROUP BY ${authActivityLogs.userId}, DATE(${authActivityLogs.createdAt})
               HAVING COUNT(DISTINCT DATE(${authActivityLogs.createdAt})) > 1)` as any,
        )
        .as('user_sessions'),

      // Average sessions per user
      this.db
        .select({
          avg: sql<number>`AVG(session_count)`,
        })
        .from(
          sql`(SELECT COUNT(*) as session_count
               FROM ${authActivityLogs}
               WHERE ${authActivityLogs.createdAt} >= ${fromDate.toISOString()}
               AND ${authActivityLogs.status} = 'success'
               AND ${authActivityLogs.userId} IS NOT NULL
               GROUP BY ${authActivityLogs.userId})` as any,
        )
        .as('user_sessions'),

      // Average session duration (simplified calculation)
      this.db
        .select({
          avg: sql<number>`AVG(5)`, // Simplified: assume 5 minutes per session
        })
        .from(authActivityLogs)
        .where(
          and(
            gte(authActivityLogs.createdAt, fromDate),
            eq(authActivityLogs.status, 'success'),
          ),
        ),
    ]);

    const totalUniqueUsers = totalUsers[0]?.count || 0;
    const returningUsersCount = returningUsers[0]?.count || 0;
    const retentionRate =
      totalUniqueUsers > 0
        ? Number(((returningUsersCount / totalUniqueUsers) * 100).toFixed(2))
        : 0;
    const avgSessionsPerUser = Math.round(avgSessionsResult[0]?.avg || 0);
    const avgSessionDuration = Math.round(avgSessionDurationResult[0]?.avg || 0);

    return {
      dailyActiveUsers: totalUniqueUsers,
      weeklyActiveUsers: totalUniqueUsers,
      monthlyActiveUsers: totalUniqueUsers,
      userRetentionRate: retentionRate,
      avgSessionsPerUser,
      avgSessionDuration,
    };
  }

  /**
   * Get authentication activity by location
   */
  async getAuthByLocation(days: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    return await this.db
      .select({
        location: authActivityLogs.location,
        successCount: sql<number>`SUM(CASE WHEN ${authActivityLogs.status} = 'success' THEN 1 ELSE 0 END)`,
        failureCount: sql<number>`SUM(CASE WHEN ${authActivityLogs.status} = 'failure' THEN 1 ELSE 0 END)`,
        totalCount: count(),
      })
      .from(authActivityLogs)
      .where(
        and(
          gte(authActivityLogs.createdAt, fromDate),
          sql`${authActivityLogs.location} IS NOT NULL`,
        ),
      )
      .groupBy(authActivityLogs.location)
      .orderBy(desc(count()));
  }

  /**
   * Get suspicious locations with high failure rates
   */
  async getSuspiciousLocations(threshold: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - 7); // Last 7 days

    return await this.db
      .select({
        location: authActivityLogs.location,
        failedAttempts: sql<number>`SUM(CASE WHEN ${authActivityLogs.status} = 'failure' THEN 1 ELSE 0 END)`,
        uniqueIps: sql<number>`COUNT(DISTINCT ${authActivityLogs.ipAddress})`,
        affectedUsers: sql<string[]>`ARRAY_AGG(DISTINCT ${authActivityLogs.username})`,
      })
      .from(authActivityLogs)
      .where(
        and(
          gte(authActivityLogs.createdAt, fromDate),
          sql`${authActivityLogs.location} IS NOT NULL`,
        ),
      )
      .groupBy(authActivityLogs.location)
      .having(sql`SUM(CASE WHEN ${authActivityLogs.status} = 'failure' THEN 1 ELSE 0 END) >= ${threshold}`)
      .orderBy(desc(sql`SUM(CASE WHEN ${authActivityLogs.status} = 'failure' THEN 1 ELSE 0 END)`));
  }

  /**
   * Get peak usage hours
   */
  async getPeakUsageHours(days: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    return await this.db
      .select({
        hour: sql<number>`EXTRACT(HOUR FROM ${authActivityLogs.createdAt})`,
        successCount: sql<number>`SUM(CASE WHEN ${authActivityLogs.status} = 'success' THEN 1 ELSE 0 END)`,
        failureCount: sql<number>`SUM(CASE WHEN ${authActivityLogs.status} = 'failure' THEN 1 ELSE 0 END)`,
        totalCount: count(),
      })
      .from(authActivityLogs)
      .where(gte(authActivityLogs.createdAt, fromDate))
      .groupBy(sql`EXTRACT(HOUR FROM ${authActivityLogs.createdAt})`)
      .orderBy(sql`EXTRACT(HOUR FROM ${authActivityLogs.createdAt})`);
  }

  /**
   * Get weekly patterns (day of week)
   */
  async getWeeklyPatterns(days: number): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);

    return await this.db
      .select({
        day: sql<number>`EXTRACT(DOW FROM ${authActivityLogs.createdAt})`,
        successCount: sql<number>`SUM(CASE WHEN ${authActivityLogs.status} = 'success' THEN 1 ELSE 0 END)`,
        failureCount: sql<number>`SUM(CASE WHEN ${authActivityLogs.status} = 'failure' THEN 1 ELSE 0 END)`,
        totalCount: count(),
      })
      .from(authActivityLogs)
      .where(gte(authActivityLogs.createdAt, fromDate))
      .groupBy(sql`EXTRACT(DOW FROM ${authActivityLogs.createdAt})`)
      .orderBy(sql`EXTRACT(DOW FROM ${authActivityLogs.createdAt})`);
  }

  /**
   * Get brute force analysis by IP address
   */
  async getBruteForceAnalysis(timeWindow: number): Promise<any[]> {
    const fromDate = new Date(Date.now() - timeWindow * 60 * 1000);

    return await this.db
      .select({
        ipAddress: authActivityLogs.ipAddress,
        failedAttempts: sql<number>`COUNT(*)`,
        uniqueUsernames: sql<number>`COUNT(DISTINCT ${authActivityLogs.username})`,
        firstAttempt: sql<Date>`MIN(${authActivityLogs.createdAt})`,
        lastAttempt: sql<Date>`MAX(${authActivityLogs.createdAt})`,
      })
      .from(authActivityLogs)
      .where(
        and(
          gte(authActivityLogs.createdAt, fromDate),
          eq(authActivityLogs.status, 'failure'),
          sql`${authActivityLogs.ipAddress} IS NOT NULL`,
        ),
      )
      .groupBy(authActivityLogs.ipAddress)
      .having(sql`COUNT(*) >= 5`) // At least 5 failed attempts
      .orderBy(desc(sql`COUNT(*)`));
  }

  /**
   * Get IP reputation scores
   */
  async getIpReputationScores(): Promise<any[]> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - 30); // Last 30 days

    return await this.db
      .select({
        ipAddress: authActivityLogs.ipAddress,
        totalAttempts: count(),
        successCount: sql<number>`SUM(CASE WHEN ${authActivityLogs.status} = 'success' THEN 1 ELSE 0 END)`,
        failureCount: sql<number>`SUM(CASE WHEN ${authActivityLogs.status} = 'failure' THEN 1 ELSE 0 END)`,
        uniqueUsers: sql<number>`COUNT(DISTINCT ${authActivityLogs.userId})`,
        locations: sql<string[]>`ARRAY_AGG(DISTINCT ${authActivityLogs.location})`,
      })
      .from(authActivityLogs)
      .where(
        and(
          gte(authActivityLogs.createdAt, fromDate),
          sql`${authActivityLogs.ipAddress} IS NOT NULL`,
        ),
      )
      .groupBy(authActivityLogs.ipAddress)
      .orderBy(desc(count()));
  }
}

