import { Module, Global } from '@nestjs/common';
import { DrizzleService } from './drizzle.service';

@Global()
@Module({
  providers: [
    DrizzleService,
    {
      provide: 'DRIZZLE_DB',
      useFactory: (drizzleService: DrizzleService) => drizzleService.db,
      inject: [DrizzleService],
    },
  ],
  exports: [DrizzleService, 'DRIZZLE_DB'],
})
export class DrizzleModule {}
