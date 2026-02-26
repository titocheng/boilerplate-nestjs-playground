import { Controller, Get, Query, UseGuards, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ActivityLoggerService } from './activity-logger.service';
import { QueryAuthLogsDto } from './dto/query-auth-logs.dto';
import { QueryPageLogsDto } from './dto/query-page-logs.dto';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';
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
      query.startDate ? new Date(query.startDate) : undefined,
      query.endDate ? new Date(query.endDate) : undefined,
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
      query.startDate ? new Date(query.startDate) : undefined,
      query.endDate ? new Date(query.endDate) : undefined,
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
    description: 'Returns combined summary: logins, active users, top pages, failure rate, avg response time',
  })
  async getDashboard(@Query() query: AnalyticsQueryDto) {
    const startDate = query.startDate ? new Date(query.startDate) : undefined;
    const endDate = query.endDate ? new Date(query.endDate) : undefined;

    const [authStats, pageStats] = await Promise.all([
      this.activityLoggerService.getAuthStats(startDate, endDate),
      this.activityLoggerService.getPageStats(startDate, endDate),
    ]);

    return {
      data: {
        auth: {
          totalLogins: authStats.successful,
          failedLogins: authStats.failed,
          failureRate: authStats.failureRate.toFixed(2) + '%',
        },
        pages: {
          totalVisits: pageStats.totalVisits,
          uniqueUsers: pageStats.uniqueUsers,
          avgResponseTime: pageStats.avgResponseTime + 'ms',
          topPages: pageStats.topPages.slice(0, 5),
        },
        period: {
          startDate,
          endDate,
        },
      },
    };
  }
}

