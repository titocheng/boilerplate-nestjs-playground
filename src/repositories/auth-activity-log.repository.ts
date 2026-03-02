import { Injectable } from '@nestjs/common';
import { eq, and, desc, gte, lte, sql, count } from 'drizzle-orm';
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
}

