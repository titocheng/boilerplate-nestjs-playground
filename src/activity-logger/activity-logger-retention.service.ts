import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { ActivityLoggerService } from './activity-logger.service';

@Injectable()
export class ActivityLoggerRetentionService {
  private readonly logger = new Logger(ActivityLoggerRetentionService.name);
  private readonly authLogRetentionDays: number;
  private readonly pageLogRetentionDays: number;

  constructor(
    private readonly activityLoggerService: ActivityLoggerService,
    private readonly configService: ConfigService,
  ) {
    // Default retention: 1 year for auth logs, 90 days for page logs
    this.authLogRetentionDays = this.configService.get<number>('AUTH_LOG_RETENTION_DAYS', 365);
    this.pageLogRetentionDays = this.configService.get<number>('PAGE_LOG_RETENTION_DAYS', 90);

    this.logger.log(
      `Data retention configured: Auth logs=${this.authLogRetentionDays} days, Page logs=${this.pageLogRetentionDays} days`,
    );
  }

  /**
   * Run daily at 2 AM to clean up old logs
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async handleLogCleanup() {
    this.logger.log('Starting scheduled log cleanup...');

    try {
      // Clean up auth logs
      const deletedAuthLogs = await this.activityLoggerService.deleteOldAuthLogs(
        this.authLogRetentionDays,
      );
      this.logger.log(
        `Deleted ${deletedAuthLogs} auth logs older than ${this.authLogRetentionDays} days`,
      );

      // Clean up page logs
      const deletedPageLogs = await this.activityLoggerService.deleteOldPageLogs(
        this.pageLogRetentionDays,
      );
      this.logger.log(
        `Deleted ${deletedPageLogs} page logs older than ${this.pageLogRetentionDays} days`,
      );

      this.logger.log('Log cleanup completed successfully');
    } catch (error) {
      this.logger.error(`Log cleanup failed: ${error.message}`, error.stack);
    }
  }

  /**
   * Manual cleanup method (can be called via admin endpoint if needed)
   */
  async manualCleanup(
    authLogDays?: number,
    pageLogDays?: number,
  ): Promise<{
    deletedAuthLogs: number;
    deletedPageLogs: number;
  }> {
    const authDays = authLogDays || this.authLogRetentionDays;
    const pageDays = pageLogDays || this.pageLogRetentionDays;

    const deletedAuthLogs = await this.activityLoggerService.deleteOldAuthLogs(authDays);
    const deletedPageLogs = await this.activityLoggerService.deleteOldPageLogs(pageDays);

    this.logger.log(
      `Manual cleanup: Deleted ${deletedAuthLogs} auth logs and ${deletedPageLogs} page logs`,
    );

    return {
      deletedAuthLogs,
      deletedPageLogs,
    };
  }
}
