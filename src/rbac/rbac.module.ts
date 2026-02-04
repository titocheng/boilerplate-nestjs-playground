import { Module } from '@nestjs/common';
import { DrizzleModule } from '../drizzle/drizzle.module';
import { RbacService } from './rbac.service';
import { RolesController } from './roles/roles.controller';
import { RolesService } from './roles/roles.service';
import { PermissionsController } from './permissions/permissions.controller';
import { PermissionsService } from './permissions/permissions.service';

@Module({
  imports: [DrizzleModule],
  controllers: [RolesController, PermissionsController],
  providers: [RbacService, RolesService, PermissionsService],
  exports: [RbacService, RolesService, PermissionsService],
})
export class RbacModule {}
