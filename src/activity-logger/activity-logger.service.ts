import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { IpLocationHelper } from './helpers/ip-location.helper';
import { AuthEventLogData, PageVisitLogData } from './interfaces/activity-log.interface';
import { AuthActivityLogRepository } from '../repositories/auth-activity-log.repository';
import { PageActivityLogRepository } from '../repositories/page-activity-log.repository';

@Injectable()
export class ActivityLoggerService {
  private readonly logger = new Logger(ActivityLoggerService.name);

  constructor(
    private readonly authActivityLogRepository: AuthActivityLogRepository,
    private readonly pageActivityLogRepository: PageActivityLogRepository,
  ) {}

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
        attempts = (await this.authActivityLogRepository.countFailedAttempts(data.ipAddress, data.username, 15)) + 1;
      }

      await this.authActivityLogRepository.create({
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
            attempts = (await this.authActivityLogRepository.countFailedAttempts(data.ipAddress, data.username, 15)) + 1;
          }

          await this.authActivityLogRepository.create({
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

      await this.pageActivityLogRepository.create({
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
          await this.pageActivityLogRepository.create({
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
    return await this.authActivityLogRepository.query(filters);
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
    return await this.pageActivityLogRepository.query(filters);
  }

  /**
   * Get auth activity stats
   */
  async getAuthStats(range: 'today' | 'week' | 'month' | 'quarter' | 'year') {
    return await this.authActivityLogRepository.getStats(range);
  }

  /**
   * Get page activity stats
   */
  async getPageStats(range: 'today' | 'week' | 'month' | 'quarter' | 'year') {
    return await this.pageActivityLogRepository.getStats(range);
  }

  /**
   * Get suspicious auth logs (high failed attempts)
   */
  async getSuspiciousLogs(threshold: number = 3) {
    return await this.authActivityLogRepository.getSuspiciousLogs(threshold);
  }

  /**
   * Delete old logs (for data retention)
   */
  async deleteOldAuthLogs(olderThanDays: number): Promise<number> {
    try {
      await this.authActivityLogRepository.deleteOlderThan(olderThanDays);
      return 1;
    } catch (error) {
      this.logger.error(`Failed to delete old auth logs: ${error.message}`);
      return 0;
    }
  }

  async deleteOldPageLogs(olderThanDays: number): Promise<number> {
    try {
      await this.pageActivityLogRepository.deleteOlderThan(olderThanDays);
      return 1;
    } catch (error) {
      this.logger.error(`Failed to delete old page logs: ${error.message}`);
      return 0;
    }
  }
}

