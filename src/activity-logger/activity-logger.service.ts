import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { sql, and, desc, gte, count } from 'drizzle-orm';
import { IpLocationHelper } from './helpers/ip-location.helper';
import { AuthEventLogData, PageVisitLogData } from './interfaces/activity-log.interface';
import { AuthActivityLogRepository } from '../repositories/auth-activity-log.repository';
import { PageActivityLogRepository } from '../repositories/page-activity-log.repository';
import { pageActivityLogs } from '../drizzle/schema';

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
      const location = data.ipAddress ? await IpLocationHelper.resolve(data.ipAddress) : null;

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
          const location = data.ipAddress ? await IpLocationHelper.resolve(data.ipAddress) : null;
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
      const location = data.ipAddress ? await IpLocationHelper.resolve(data.ipAddress) : null;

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
          const location = data.ipAddress ? await IpLocationHelper.resolve(data.ipAddress) : null;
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

  // ============================================
  // User Behavior Analytics
  // ============================================

  /**
   * Get user engagement metrics
   */
  async getUserEngagement(range: string = 'week') {
    const rangeInDays: Record<string, number> = {
      today: 1,
      week: 7,
      month: 30,
      quarter: 90,
      year: 365,
    };

    const days = rangeInDays[range] ?? 7;
    return await this.authActivityLogRepository.getUserEngagementMetrics(days);
  }

  /**
   * Get most active users
   */
  async getMostActiveUsers(limit: number = 10, range: string = 'week') {
    try {
      console.log('ActivityLoggerService.getMostActiveUsers called with:', { limit, range });
      const rangeInDays: Record<string, number> = {
        today: 1,
        week: 7,
        month: 30,
        quarter: 90,
        year: 365,
      };

      const days = rangeInDays[range] ?? 7;
      console.log('Calculated days:', days);
      
      const users = await this.authActivityLogRepository.getMostActiveUsers(limit, days);
      console.log('Repository returned users:', users);
      
      // Enrich with page visit counts
      const enrichedUsers = await Promise.all(
        users.map(async (user) => {
          try {
            const pageVisits = await this.pageActivityLogRepository.getUserPageJourney(user.userId, days);
            const totalPageVisits = pageVisits.reduce((sum, session) => sum + session.visitCount, 0);
            
            return {
              userId: user.userId,
              username: user.username,
              loginCount: Number(user.loginCount),
              pageVisitCount: totalPageVisits,
              lastActive: user.lastActive,
            };
          } catch (err) {
            console.error('Error enriching user:', user, err);
            throw err;
          }
        }),
      );

      const result = {
        data: enrichedUsers,
        period: range,
      };
      console.log('Final result:', result);
      return result;
    } catch (error) {
      console.error('Error in getMostActiveUsers service:', error);
      throw error;
    }
  }

  /**
   * Get user journey analysis
   */
  async getUserJourney(userId: string, range: string = 'week') {
    const rangeInDays: Record<string, number> = {
      today: 1,
      week: 7,
      month: 30,
      quarter: 90,
      year: 365,
    };

    const days = rangeInDays[range] ?? 7;
    const sessions = await this.pageActivityLogRepository.getUserPageJourney(userId, days);

    return {
      userId,
      sessions: sessions.map((session) => ({
        sessionId: session.sessionId,
        startTime: session.startTime,
        endTime: session.endTime,
        pagesVisited: session.pagesVisited,
        actions: session.actions,
        duration: Math.round((new Date(session.endTime).getTime() - new Date(session.startTime).getTime()) / 60000), // minutes
      })),
    };
  }

  // ============================================
  // Geographic Analytics
  // ============================================

  /**
   * Get geographic analytics
   */
  async getGeographicAnalytics(range: string = 'week') {
    const rangeInDays: Record<string, number> = {
      today: 1,
      week: 7,
      month: 30,
      quarter: 90,
      year: 365,
    };

    const days = rangeInDays[range] ?? 7;
    const [authByLocation, pageViewsByLocation] = await Promise.all([
      this.authActivityLogRepository.getAuthByLocation(days),
      this.pageActivityLogRepository.getPageViewsByLocation(days),
    ]);

    // Calculate failure rates for auth locations
    const authWithFailureRates = authByLocation.map((location) => {
      const total = Number(location.totalCount);
      const failureRate = total > 0 ? Number(((Number(location.failureCount) / total) * 100).toFixed(2)) : 0;
      return {
        location: location.location,
        successCount: Number(location.successCount),
        failureCount: Number(location.failureCount),
        failureRate,
      };
    });

    return {
      authByLocation: authWithFailureRates,
      pageViewsByLocation,
    };
  }

  /**
   * Get suspicious locations
   */
  async getSuspiciousLocations(threshold: number = 5) {
    const locations = await this.authActivityLogRepository.getSuspiciousLocations(threshold);
    
    // Calculate risk levels
    const locationsWithRisk = locations.map((location) => {
      const failedAttempts = Number(location.failedAttempts);
      const uniqueIps = Number(location.uniqueIps);
      let riskLevel: 'low' | 'medium' | 'high' = 'low';

      if (failedAttempts > 50 || uniqueIps > 10) {
        riskLevel = 'high';
      } else if (failedAttempts > 20 || uniqueIps > 5) {
        riskLevel = 'medium';
      }

      return {
        location: location.location,
        failedAttempts,
        uniqueIps,
        affectedUsers: location.affectedUsers,
        riskLevel,
      };
    });

    return { data: locationsWithRisk };
  }

  // ============================================
  // Temporal Analytics
  // ============================================

  /**
   * Get peak usage hours
   */
  async getPeakUsageHours(range: string = 'week') {
    const rangeInDays: Record<string, number> = {
      today: 1,
      week: 7,
      month: 30,
      quarter: 90,
      year: 365,
    };

    const days = rangeInDays[range] ?? 7;
    const [authActivity, pageActivity] = await Promise.all([
      this.authActivityLogRepository.getPeakUsageHours(days),
      this.pageActivityLogRepository.getPeakUsageHours(days),
    ]);

    return {
      authActivity: authActivity.map((hour) => ({
        hour: Number(hour.hour),
        successCount: Number(hour.successCount),
        failureCount: Number(hour.failureCount),
      })),
      pageActivity: pageActivity.map((hour) => ({
        hour: Number(hour.hour),
        visitCount: Number(hour.totalCount),
        uniqueUsers: Number(hour.uniqueUsers),
      })),
    };
  }

  /**
   * Get weekly patterns
   */
  async getWeeklyPatterns(range: string = 'week') {
    const rangeInDays: Record<string, number> = {
      today: 1,
      week: 7,
      month: 30,
      quarter: 90,
      year: 365,
    };

    const days = rangeInDays[range] ?? 7;
    const [authActivity, pageActivity] = await Promise.all([
      this.authActivityLogRepository.getWeeklyPatterns(days),
      this.pageActivityLogRepository.getWeeklyPatterns(days),
    ]);

    return {
      authActivity: authActivity.map((day) => ({
        day: Number(day.day),
        successCount: Number(day.successCount),
        failureCount: Number(day.failureCount),
      })),
      pageActivity: pageActivity.map((day) => ({
        day: Number(day.day),
        visitCount: Number(day.totalCount),
        uniqueUsers: Number(day.uniqueUsers),
      })),
    };
  }

  // ============================================
  // Security Analytics
  // ============================================

  /**
   * Get brute force analysis
   */
  async getBruteForceAnalysis(timeWindow: number = 60) {
    const analysis = await this.authActivityLogRepository.getBruteForceAnalysis(timeWindow);
    
    // Calculate summary statistics
    const totalSuspiciousIps = analysis.length;
    const totalFailedAttempts = analysis.reduce((sum, ip) => sum + Number(ip.failedAttempts), 0);
    const potentiallyBlocked = analysis.filter((ip) => ip.failedAttempts > 10).length;

    return {
      data: analysis.map((ip) => ({
        ipAddress: ip.ipAddress,
        failedAttempts: Number(ip.failedAttempts),
        uniqueUsernames: Number(ip.uniqueUsernames),
        timeWindow,
        isBlocked: ip.failedAttempts > 10,
        firstAttempt: ip.firstAttempt,
        lastAttempt: ip.lastAttempt,
      })),
      summary: {
        totalSuspiciousIps,
        totalFailedAttempts,
        potentiallyBlocked,
      },
    };
  }

  /**
   * Get IP reputation scores
   */
  async getIpReputation() {
    const scores = await this.authActivityLogRepository.getIpReputationScores();
    
    // Calculate risk scores and levels
    const scoresWithRisk = scores.map((ip) => {
      const total = Number(ip.totalAttempts);
      const successRate = total > 0 ? Number(((Number(ip.successCount) / total) * 100).toFixed(2)) : 0;
      const failureRate = 100 - successRate;
      
      // Calculate risk score (0-100, higher is riskier)
      const riskScore = Math.min(100, Math.round(failureRate * 0.7 + (total > 100 ? 10 : 0) + (Number(ip.uniqueUsers) > 5 ? 10 : 0)));
      
      let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';
      if (riskScore >= 80) {
        riskLevel = 'critical';
      } else if (riskScore >= 60) {
        riskLevel = 'high';
      } else if (riskScore >= 30) {
        riskLevel = 'medium';
      }

      return {
        ipAddress: ip.ipAddress,
        totalAttempts: total,
        successRate,
        uniqueUsers: Number(ip.uniqueUsers),
        locations: ip.locations.filter((loc) => loc !== null),
        riskScore,
        riskLevel,
      };
    });

    return { data: scoresWithRisk };
  }

  /**
   * Get device analytics
   */
  async getDeviceAnalytics(range: string = 'week') {
    const rangeInDays: Record<string, number> = {
      today: 1,
      week: 7,
      month: 30,
      quarter: 90,
      year: 365,
    };

    const days = rangeInDays[range] ?? 7;
    const devices = await this.pageActivityLogRepository.getDeviceAnalytics(days);
    
    // Calculate suspicious devices
    const devicesWithSuspicion = devices.map((device) => {
      const loginCount = Number(device.loginCount);
      const uniqueIps = Number(device.uniqueIps);
      const isSuspicious = loginCount > 100 || uniqueIps > 10;

      return {
        userAgent: device.userAgent,
        loginCount,
        successRate: 100, // Simplified - would need auth logs to calculate properly
        uniqueIps,
        locations: device.locations.filter((loc) => loc !== null),
        isSuspicious,
      };
    });

    return { data: devicesWithSuspicion };
  }

  // ============================================
  // Performance Analytics
  // ============================================

  /**
   * Get response time analysis
   */
  async getResponseTimeAnalysis(range: string = 'week') {
    try {
      console.log('ActivityLoggerService.getResponseTimeAnalysis called with:', { range });
      const rangeInDays: Record<string, number> = {
        today: 1,
        week: 7,
        month: 30,
        quarter: 90,
        year: 365,
      };

      const days = rangeInDays[range] ?? 7;
      console.log('Calculated days:', days);
      
      const percentiles = await this.pageActivityLogRepository.getResponseTimePercentiles(days);
      console.log('Percentiles result:', percentiles);
      
      const byPath = await this.pageActivityLogRepository.getResponseTimeByPath(days);
      console.log('ByPath result:', byPath);

      const result = {
        percentiles,
        byPath: byPath.map((row) => ({
          path: row.path,
          avgResponseTime: Math.round(Number(row.avgResponseTime)),
          maxResponseTime: Math.round(Number(row.maxResponseTime)),
          requestCount: Number(row.requestCount),
        })),
      };
      console.log('Final result:', result);
      return result;
    } catch (error) {
      console.error('Error in getResponseTimeAnalysis service:', error);
      throw error;
    }
  }

  /**
   * Get error rate analysis
   */
  async getErrorRateAnalysis(range: string = 'week') {
    const rangeInDays: Record<string, number> = {
      today: 1,
      week: 7,
      month: 30,
      quarter: 90,
      year: 365,
    };

    const days = rangeInDays[range] ?? 7;
    return await this.pageActivityLogRepository.getErrorRateAnalysis(days);
  }
}
