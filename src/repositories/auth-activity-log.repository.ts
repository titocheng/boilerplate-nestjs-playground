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
  async getStats(startDate?: Date, endDate?: Date) {
    const conditions = [];
    if (startDate) conditions.push(gte(authActivityLogs.createdAt, startDate));
    if (endDate) conditions.push(lte(authActivityLogs.createdAt, endDate));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Total events
    const totalResult = await this.db
      .select({ count: count() })
      .from(authActivityLogs)
      .where(whereClause);

    // Success count
    const successResult = await this.db
      .select({ count: count() })
      .from(authActivityLogs)
      .where(and(eq(authActivityLogs.status, 'success'), whereClause));

    // Failure count
    const failureResult = await this.db
      .select({ count: count() })
      .from(authActivityLogs)
      .where(and(eq(authActivityLogs.status, 'failure'), whereClause));

    // Top IPs
    const topIps = await this.db
      .select({
        ipAddress: authActivityLogs.ipAddress,
        count: count(),
      })
      .from(authActivityLogs)
      .where(whereClause)
      .groupBy(authActivityLogs.ipAddress)
      .orderBy(desc(count()))
      .limit(10);

    // Top locations
    const topLocations = await this.db
      .select({
        location: authActivityLogs.location,
        count: count(),
      })
      .from(authActivityLogs)
      .where(whereClause)
      .groupBy(authActivityLogs.location)
      .orderBy(desc(count()))
      .limit(10);

    return {
      total: totalResult[0]?.count || 0,
      successful: successResult[0]?.count || 0,
      failed: failureResult[0]?.count || 0,
      failureRate: totalResult[0]?.count
        ? ((failureResult[0]?.count || 0) / totalResult[0].count) * 100
        : 0,
      topIps: topIps.filter((item) => item.ipAddress),
      topLocations: topLocations.filter((item) => item.location),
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

