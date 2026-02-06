import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Reflector } from '@nestjs/core';
import { ActivityLoggerService } from '../activity-logger.service';
import { SKIP_ACTIVITY_LOG_KEY } from '../decorators/skip-activity-log.decorator';
import { TRACK_ACTIVITY_KEY } from '../decorators/track-activity.decorator';

@Injectable()
export class ActivityLoggingInterceptor implements NestInterceptor {
  constructor(
    private readonly activityLoggerService: ActivityLoggerService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    // Check if this route should skip logging
    const skipLog = this.reflector.getAllAndOverride<boolean>(SKIP_ACTIVITY_LOG_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (skipLog) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();

    // Skip certain paths by default
    const path = request.route?.path || request.url;
    if (this.shouldSkipPath(path)) {
      return next.handle();
    }

    // Capture start time
    const startTime = Date.now();

    // Get route name from decorator if available
    const routeName = this.reflector.getAllAndOverride<string>(TRACK_ACTIVITY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    return next.handle().pipe(
      tap((data) => {
        // Calculate response time
        const responseTime = Date.now() - startTime;

        // Extract request metadata
        const userId = request.user?.id || request.user?.sub || null;
        const method = request.method;
        const ipAddress = request.ip || request.socket?.remoteAddress || null;
        const userAgent = request.headers['user-agent'] || null;
        const referrer = request.headers['referer'] || request.headers['referrer'] || null;
        const statusCode = response.statusCode;

        // Fire-and-forget log (don't await)
        this.activityLoggerService.logPageVisit({
          userId,
          method,
          path,
          routeName: typeof routeName === 'string' ? routeName : undefined,
          statusCode,
          responseTime,
          ipAddress,
          userAgent,
          referrer,
          metadata: {
            responseBody:
              data && typeof data === 'object'
                ? JSON.stringify(data).substring(0, 1000)
                : data
                  ? String(data).substring(0, 1000)
                  : null,
          },
        });
      }),
    );
  }

  /**
   * Check if path should be skipped by default
   */
  private shouldSkipPath(path: string): boolean {
    const skipPaths = [
      '/api/docs',
      '/docs',
      '/health',
      '/api/health',
      '/favicon.ico',
      '/robots.txt',
    ];

    return skipPaths.some((skipPath) => path.includes(skipPath));
  }
}

