import { Controller, Get, Query, UseGuards, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ActivityLoggerService } from './activity-logger.service';
import { QueryAuthLogsDto } from './dto/query-auth-logs.dto';
import { QueryPageLogsDto } from './dto/query-page-logs.dto';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';
import {
  UserAnalyticsQueryDto,
  GeographicQueryDto,
  SecurityQueryDto,
  PerformanceQueryDto,
} from './dto/user-analytics-query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { Permissions as Perms } from '../rbac/constants/permissions';
import { RbacRoles } from '../rbac/decorators/rbac-roles.decorator';
import { Roles } from '@/rbac/constants';
import { ThrottlerGuard } from '@nestjs/throttler';

@ApiTags('Activity Logger')
@Controller('activity')
@UseGuards(JwtAuthGuard, PermissionsGuard, ThrottlerGuard)
@ApiBearerAuth()
export class ActivityLoggerController {
  constructor(private readonly activityLoggerService: ActivityLoggerService) {}

  // ============================================
  // Auth Activity Endpoints
  // ============================================

  @Get('auth')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get auth activity logs with filters' })
  @ApiResponse({ status: 200, description: 'Returns paginated auth logs' })
  async getAuthLogs(@Query() query: QueryAuthLogsDto) {
    const logs = await this.activityLoggerService.queryAuthLogs({
      userId: query.userId,
      eventType: query.eventType,
      status: query.status,
      ipAddress: query.ipAddress,
      startDate: query.startDate ? new Date(query.startDate) : undefined,
      endDate: query.endDate ? new Date(query.endDate) : undefined,
      limit: query.limit,
      offset: query.offset,
    });

    return {
      data: logs,
      pagination: {
        limit: query.limit,
        offset: query.offset,
      },
    };
  }

  @Get('auth/stats')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get auth activity statistics' })
  @ApiResponse({ status: 200, description: 'Returns aggregated auth stats' })
  async getAuthStats(@Query() query: AnalyticsQueryDto) {
    const stats = await this.activityLoggerService.getAuthStats(
      query.range as 'today' | 'week' | 'month' | 'quarter' | 'year',
    );

    return { data: stats };
  }

  @Get('auth/user/:userId')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get auth history for a specific user' })
  @ApiResponse({ status: 200, description: 'Returns user auth history' })
  async getUserAuthHistory(@Param('userId') userId: string, @Query() query: QueryAuthLogsDto) {
    const logs = await this.activityLoggerService.queryAuthLogs({
      userId,
      startDate: query.startDate ? new Date(query.startDate) : undefined,
      endDate: query.endDate ? new Date(query.endDate) : undefined,
      limit: query.limit,
      offset: query.offset,
    });

    return { data: logs };
  }

  @Get('auth/suspicious')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get suspicious auth logs (high failed attempts)' })
  @ApiResponse({ status: 200, description: 'Returns logs with high failure attempts' })
  async getSuspiciousLogs(@Query('threshold') threshold?: number) {
    const logs = await this.activityLoggerService.getSuspiciousLogs(threshold || 3);
    return { data: logs };
  }

  // ============================================
  // Page Activity Endpoints
  // ============================================

  @Get('pages')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get page activity logs with filters' })
  @ApiResponse({ status: 200, description: 'Returns paginated page visit logs' })
  async getPageLogs(@Query() query: QueryPageLogsDto) {
    const logs = await this.activityLoggerService.queryPageLogs({
      userId: query.userId,
      path: query.path,
      method: query.method,
      startDate: query.startDate ? new Date(query.startDate) : undefined,
      endDate: query.endDate ? new Date(query.endDate) : undefined,
      limit: query.limit,
      offset: query.offset,
    });

    return {
      data: logs,
      pagination: {
        limit: query.limit,
        offset: query.offset,
      },
    };
  }

  @Get('pages/stats')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get page activity statistics' })
  @ApiResponse({ status: 200, description: 'Returns aggregated page stats including top pages' })
  async getPageStats(@Query() query: AnalyticsQueryDto) {
    const stats = await this.activityLoggerService.getPageStats(
      query.range as 'today' | 'week' | 'month' | 'quarter' | 'year',
    );

    return { data: stats };
  }

  @Get('pages/user/:userId')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get page visit history for a specific user' })
  @ApiResponse({ status: 200, description: 'Returns user page visit history (user journey)' })
  async getUserPageHistory(@Param('userId') userId: string, @Query() query: QueryPageLogsDto) {
    const logs = await this.activityLoggerService.queryPageLogs({
      userId,
      startDate: query.startDate ? new Date(query.startDate) : undefined,
      endDate: query.endDate ? new Date(query.endDate) : undefined,
      limit: query.limit,
      offset: query.offset,
    });

    return { data: logs };
  }

  // ============================================
  // Dashboard Summary
  // ============================================

  @Get('dashboard')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get combined dashboard summary' })
  @ApiResponse({
    status: 200,
    description:
      'Returns combined summary: logins, active users, top pages, failure rate, avg response time',
  })
  async getDashboard(@Query() query: AnalyticsQueryDto) {
    const range = query.range as 'today' | 'week' | 'month' | 'quarter' | 'year';
    const [authStats, pageStats] = await Promise.all([
      this.activityLoggerService.getAuthStats(range),
      this.activityLoggerService.getPageStats(range),
    ]);

    return {
      data: {
        authSummary: {
          totalLogins: authStats.summary.successful,
          failedLogins: authStats.summary.failed,
          failureRate: authStats.summary.failureRate.toFixed(2) + '%',
          successRate: authStats.summary.successRate.toFixed(2) + '%',
        },
        pageSummary: {
          totalVisits: pageStats.summary.totalVisits,
          uniqueUsers: pageStats.summary.uniqueUsers,
          avgResponseTime: pageStats.summary.avgResponseTime + 'ms',
        },
        metrics: {
          totalVisits: { label: 'Total Visits', value: pageStats.summary.totalVisits },
          uniqueUsers: { label: 'Unique Users', value: pageStats.summary.uniqueUsers },
          avgResponseTime: {
            label: 'Average Response Time',
            value: pageStats.summary.avgResponseTime + 'ms',
          },
          totalLogins: { label: 'Total Logins', value: authStats.summary.total },
          failedLogins: { label: 'Failed Logins', value: authStats.summary.failed },
          failureRate: {
            label: 'Failure Rate',
            value: authStats.summary.failureRate.toFixed(2) + '%',
          },
          successRate: {
            label: 'Success Rate',
            value: authStats.summary.successRate.toFixed(2) + '%',
          },
        },
        topPages: pageStats.topPages.slice(0, 5),
        chartData: {
          auth: authStats.trendChart,
          pages: pageStats.trendChart,
        },
        period: {
          range,
        },
      },
    };
  }

  // ============================================
  // User Behavior Analytics
  // ============================================

  @Get('users/engagement')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get user engagement metrics' })
  @ApiResponse({
    status: 200,
    description: 'Returns DAU, WAU, MAU, retention rate, and session metrics',
  })
  async getUserEngagement(@Query() query: UserAnalyticsQueryDto) {
    const metrics = await this.activityLoggerService.getUserEngagement(query.range);
    return { data: metrics };
  }

  @Get('users/most-active')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get most active users' })
  @ApiResponse({
    status: 200,
    description: 'Returns users with highest login and page visit counts',
  })
  async getMostActiveUsers(@Query() query: UserAnalyticsQueryDto) {
    try {
      console.log('getMostActiveUsers called with:', { limit: query.limit, range: query.range });
      const users = await this.activityLoggerService.getMostActiveUsers(query.limit, query.range);
      console.log('getMostActiveUsers result:', users);
      return users;
    } catch (error) {
      console.error('Error in getMostActiveUsers:', error);
      throw error;
    }
  }

  @Get('users/:userId/journey')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get user journey analysis' })
  @ApiResponse({ status: 200, description: 'Returns user sessions with pages visited and actions' })
  async getUserJourney(@Param('userId') userId: string, @Query() query: UserAnalyticsQueryDto) {
    const journey = await this.activityLoggerService.getUserJourney(userId, query.range);
    return { data: journey };
  }

  // ============================================
  // Geographic Analytics
  // ============================================

  @Get('analytics/geographic')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get geographic analytics' })
  @ApiResponse({ status: 200, description: 'Returns auth and page activity by location' })
  async getGeographicAnalytics(@Query() query: GeographicQueryDto) {
    const analytics = await this.activityLoggerService.getGeographicAnalytics(query.range);
    return { data: analytics };
  }

  @Get('analytics/suspicious-locations')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get suspicious locations' })
  @ApiResponse({ status: 200, description: 'Returns locations with high failure rates' })
  async getSuspiciousLocations(@Query() query: GeographicQueryDto) {
    const locations = await this.activityLoggerService.getSuspiciousLocations(query.threshold);
    return locations;
  }

  // ============================================
  // Temporal Analytics
  // ============================================

  @Get('analytics/peak-hours')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get peak usage hours' })
  @ApiResponse({ status: 200, description: 'Returns activity distribution by hour of day' })
  async getPeakUsageHours(@Query() query: UserAnalyticsQueryDto) {
    const hours = await this.activityLoggerService.getPeakUsageHours(query.range);
    return { data: hours };
  }

  @Get('analytics/weekly-patterns')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get weekly patterns' })
  @ApiResponse({ status: 200, description: 'Returns activity distribution by day of week' })
  async getWeeklyPatterns(@Query() query: UserAnalyticsQueryDto) {
    const patterns = await this.activityLoggerService.getWeeklyPatterns(query.range);
    return { data: patterns };
  }

  // ============================================
  // Security Analytics
  // ============================================

  @Get('security/brute-force')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get brute force analysis' })
  @ApiResponse({ status: 200, description: 'Returns IPs with high failed attempt rates' })
  async getBruteForceAnalysis(@Query() query: SecurityQueryDto) {
    const analysis = await this.activityLoggerService.getBruteForceAnalysis(query.timeWindow);
    return analysis;
  }

  @Get('security/ip-reputation')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get IP reputation scores' })
  @ApiResponse({ status: 200, description: 'Returns IP addresses with risk scores and levels' })
  async getIpReputation() {
    const reputation = await this.activityLoggerService.getIpReputation();
    return reputation;
  }

  @Get('security/device-analytics')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get device analytics' })
  @ApiResponse({ status: 200, description: 'Returns device fingerprinting analysis' })
  async getDeviceAnalytics(@Query() query: UserAnalyticsQueryDto) {
    const devices = await this.activityLoggerService.getDeviceAnalytics(query.range);
    return devices;
  }

  // ============================================
  // Performance Analytics
  // ============================================

  @Get('performance/response-times')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get response time analysis' })
  @ApiResponse({ status: 200, description: 'Returns response time percentiles and path analysis' })
  async getResponseTimeAnalysis(@Query() query: PerformanceQueryDto) {
    try {
      console.log('getResponseTimeAnalysis called with:', { range: query.range });
      const analysis = await this.activityLoggerService.getResponseTimeAnalysis(query.range);
      console.log('getResponseTimeAnalysis result:', analysis);
      return { data: analysis };
    } catch (error) {
      console.error('Error in getResponseTimeAnalysis:', error);
      throw error;
    }
  }

  @Get('performance/error-rates')
  @RbacRoles(Roles.SUPER_ADMIN)
  @Permissions(Perms.ACTIVITY_VIEW)
  @ApiOperation({ summary: 'Get error rate analysis' })
  @ApiResponse({ status: 200, description: 'Returns error rates by path and status code' })
  async getErrorRateAnalysis(@Query() query: PerformanceQueryDto) {
    const analysis = await this.activityLoggerService.getErrorRateAnalysis(query.range);
    return { data: analysis };
  }
}
