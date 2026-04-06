import { Module } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { MailModule } from '../mail/mail.module';
import { DrizzleModule } from '../drizzle/drizzle.module';
import { ActivityLoggerModule } from '../activity-logger/activity-logger.module';

@Module({
  imports: [MailModule, DrizzleModule, ActivityLoggerModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
