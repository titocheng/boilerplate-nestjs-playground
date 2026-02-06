import { AuthActivityEvent, AuthActivityStatus } from '../../drizzle/schema';

export interface AuthEventLogData {
  userId?: string;
  username: string;
  eventType: AuthActivityEvent;
  loginType?: string;
  status: AuthActivityStatus;
  attempts?: number;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, any>;
}

export interface PageVisitLogData {
  userId?: string;
  method: string;
  path: string;
  routeName?: string;
  statusCode: number;
  responseTime?: number;
  ipAddress?: string;
  userAgent?: string;
  referrer?: string;
  metadata?: Record<string, any>;
}

export interface RequestMeta {
  ip: string;
  userAgent: string;
}

