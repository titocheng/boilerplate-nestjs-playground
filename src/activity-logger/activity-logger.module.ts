import { Module, Global } from '@nestjs/common';
import { ActivityLoggerService } from './activity-logger.service';
import { ActivityLoggerController } from './activity-logger.controller';
import { ActivityLoggerRetentionService } from './activity-logger-retention.service';
import { DrizzleModule } from '../drizzle/drizzle.module';
import { RbacModule } from '../rbac/rbac.module';

@Global()
@Module({
  imports: [DrizzleModule, RbacModule],
  providers: [ActivityLoggerService, ActivityLoggerRetentionService],
  controllers: [ActivityLoggerController],
  exports: [ActivityLoggerService],
})
export class ActivityLoggerModule {}

