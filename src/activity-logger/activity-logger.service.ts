import { Injectable, Logger } from '@nestjs/common';
import { DrizzleService } from '../drizzle/drizzle.service';
import { authActivityLogs, pageActivityLogs } from '../drizzle/schema';
import { v4 as uuidv4 } from 'uuid';
import { IpLocationHelper } from './helpers/ip-location.helper';
import { AuthEventLogData, PageVisitLogData } from './interfaces/activity-log.interface';
import { eq, and, desc, gte, lte, sql, count } from 'drizzle-orm';

@Injectable()
export class ActivityLoggerService {
  private readonly logger = new Logger(ActivityLoggerService.name);

  constructor(private readonly drizzle: DrizzleService) {}

  /**
   * Log authentication event (fire-and-forget)
   * Never throws - failures are logged but don't break the app
   */
  async logAuthEvent(data: AuthEventLogData): Promise<void> {
    try {
      // Resolve location asynchronously
      const location = data.ipAddress ? IpLocationHelper.resolve(data.ipAddress) : null;

      // Calculate attempts if this is a failed login
      let attempts = data.attempts || 1;
      if (data.status === 'failure' && data.ipAddress) {
        attempts = await this.calculateFailedAttempts(data.ipAddress, data.username);
      }

      await this.drizzle.db.insert(authActivityLogs).values({
        id: uuidv4(),
        userId: data.userId || null,
        username: data.username,
        eventType: data.eventType,
        loginType: data.loginType || null,
        status: data.status,
        attempts,
        ipAddress: data.ipAddress || null,
        userAgent: data.userAgent || null,
        location: location || null,
        metadata: data.metadata || null,
      });
    } catch (error) {
      // If foreign key constraint fails (user deleted), retry without userId
      if (error.message?.includes('foreign key constraint') || error.code === '23503') {
        try {
          const location = data.ipAddress ? IpLocationHelper.resolve(data.ipAddress) : null;
          let attempts = data.attempts || 1;
          if (data.status === 'failure' && data.ipAddress) {
            attempts = await this.calculateFailedAttempts(data.ipAddress, data.username);
          }

          await this.drizzle.db.insert(authActivityLogs).values({
            id: uuidv4(),
            userId: null, // Set to null since user was deleted
            username: data.username,
            eventType: data.eventType,
            loginType: data.loginType || null,
            status: data.status,
            attempts,
            ipAddress: data.ipAddress || null,
            userAgent: data.userAgent || null,
            location: location || null,
            metadata: data.metadata ? { ...data.metadata, deletedUser: data.userId } : { deletedUser: data.userId },
          });
        } catch (retryError) {
          this.logger.error(`Failed to log auth event after retry: ${retryError.message}`);
        }
      } else {
        // Log error but never throw - logging failures should not break the app
        this.logger.error(`Failed to log auth event: ${error.message}`, error.stack);
      }
    }
  }

  /**
   * Log page visit (fire-and-forget)
   * Never throws - failures are logged but don't break the app
   */
  async logPageVisit(data: PageVisitLogData): Promise<void> {
    try {
      // Resolve location asynchronously
      const location = data.ipAddress ? IpLocationHelper.resolve(data.ipAddress) : null;

      await this.drizzle.db.insert(pageActivityLogs).values({
        id: uuidv4(),
        userId: data.userId || null,
        method: data.method,
        path: data.path,
        routeName: data.routeName || null,
        statusCode: data.statusCode,
        responseTime: data.responseTime || null,
        ipAddress: data.ipAddress || null,
        userAgent: data.userAgent || null,
        location: location || null,
        referrer: data.referrer || null,
        metadata: data.metadata || null,
      });
    } catch (error) {
      // If foreign key constraint fails (user deleted), retry without userId
      if (error.message?.includes('foreign key constraint') || error.code === '23503') {
        try {
          const location = data.ipAddress ? IpLocationHelper.resolve(data.ipAddress) : null;
          await this.drizzle.db.insert(pageActivityLogs).values({
            id: uuidv4(),
            userId: null, // Set to null since user was deleted
            method: data.method,
            path: data.path,
            routeName: data.routeName || null,
            statusCode: data.statusCode,
            responseTime: data.responseTime || null,
            ipAddress: data.ipAddress || null,
            userAgent: data.userAgent || null,
            location: location || null,
            referrer: data.referrer || null,
            metadata: data.metadata ? { ...data.metadata, deletedUser: data.userId } : { deletedUser: data.userId },
          });
        } catch (retryError) {
          this.logger.error(`Failed to log page visit after retry: ${retryError.message}`);
        }
      } else {
        // Log error but never throw
        this.logger.error(`Failed to log page visit: ${error.message}`, error.stack);
      }
    }
  }

  /**
   * Calculate sequential failed login attempts from same IP or username
   * within the last 15 minutes
   */
  private async calculateFailedAttempts(ipAddress: string, username: string): Promise<number> {
    try {
      const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);

      const result = await this.drizzle.db
        .select({ count: count() })
        .from(authActivityLogs)
        .where(
          and(
            eq(authActivityLogs.status, 'failure'),
            gte(authActivityLogs.createdAt, fifteenMinutesAgo),
            sql`(${authActivityLogs.ipAddress} = ${ipAddress} OR ${authActivityLogs.username} = ${username})`,
          ),
        );

      return (result[0]?.count || 0) + 1;
    } catch (error) {
      this.logger.error(`Failed to calculate attempts: ${error.message}`);
      return 1;
    }
  }

  /**
   * Query auth activity logs with filters
   */
  async queryAuthLogs(filters: {
    userId?: string;
    eventType?: string;
    status?: string;
    ipAddress?: string;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
  }) {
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

    const query = this.drizzle.db
      .select()
      .from(authActivityLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(authActivityLogs.createdAt))
      .limit(filters.limit || 50)
      .offset(filters.offset || 0);

    return await query;
  }

  /**
   * Query page activity logs with filters
   */
  async queryPageLogs(filters: {
    userId?: string;
    path?: string;
    method?: string;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
  }) {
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

    const query = this.drizzle.db
      .select()
      .from(pageActivityLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(pageActivityLogs.createdAt))
      .limit(filters.limit || 50)
      .offset(filters.offset || 0);

    return await query;
  }

  /**
   * Get auth activity stats
   */
  async getAuthStats(startDate?: Date, endDate?: Date) {
    const conditions = [];
    if (startDate) conditions.push(gte(authActivityLogs.createdAt, startDate));
    if (endDate) conditions.push(lte(authActivityLogs.createdAt, endDate));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Total events
    const totalResult = await this.drizzle.db
      .select({ count: count() })
      .from(authActivityLogs)
      .where(whereClause);

    // Success count
    const successResult = await this.drizzle.db
      .select({ count: count() })
      .from(authActivityLogs)
      .where(and(eq(authActivityLogs.status, 'success'), whereClause));

    // Failure count
    const failureResult = await this.drizzle.db
      .select({ count: count() })
      .from(authActivityLogs)
      .where(and(eq(authActivityLogs.status, 'failure'), whereClause));

    // Top IPs
    const topIps = await this.drizzle.db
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
    const topLocations = await this.drizzle.db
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
   * Get page activity stats
   */
  async getPageStats(startDate?: Date, endDate?: Date) {
    const conditions = [];
    if (startDate) conditions.push(gte(pageActivityLogs.createdAt, startDate));
    if (endDate) conditions.push(lte(pageActivityLogs.createdAt, endDate));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Total visits
    const totalResult = await this.drizzle.db
      .select({ count: count() })
      .from(pageActivityLogs)
      .where(whereClause);

    // Unique users
    const uniqueUsersResult = await this.drizzle.db
      .select({ count: sql<number>`COUNT(DISTINCT ${pageActivityLogs.userId})` })
      .from(pageActivityLogs)
      .where(whereClause);

    // Average response time
    const avgResponseTime = await this.drizzle.db
      .select({ avg: sql<number>`AVG(${pageActivityLogs.responseTime})` })
      .from(pageActivityLogs)
      .where(whereClause);

    // Top pages
    const topPages = await this.drizzle.db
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
   * Get suspicious auth logs (high failed attempts)
   */
  async getSuspiciousLogs(threshold: number = 3) {
    return await this.drizzle.db
      .select()
      .from(authActivityLogs)
      .where(and(eq(authActivityLogs.status, 'failure'), sql`${authActivityLogs.attempts} >= ${threshold}`))
      .orderBy(desc(authActivityLogs.createdAt))
      .limit(100);
  }

  /**
   * Delete old logs (for data retention)
   */
  async deleteOldAuthLogs(olderThanDays: number): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    try {
      await this.drizzle.db
        .delete(authActivityLogs)
        .where(sql`${authActivityLogs.createdAt} < ${cutoffDate.toISOString()}`);

      // Return success - actual count not available with Drizzle
      return 1;
    } catch (error) {
      this.logger.error(`Failed to delete old auth logs: ${error.message}`);
      return 0;
    }
  }

  async deleteOldPageLogs(olderThanDays: number): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    try {
      await this.drizzle.db
        .delete(pageActivityLogs)
        .where(sql`${pageActivityLogs.createdAt} < ${cutoffDate.toISOString()}`);

      // Return success - actual count not available with Drizzle
      return 1;
    } catch (error) {
      this.logger.error(`Failed to delete old page logs: ${error.message}`);
      return 0;
    }
  }
}

