import { Controller, UseGuards } from '@nestjs/common';
import { PermissionsService } from './permissions.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';

@Controller('permissions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  // @Post()
  // @Permissions('permissions.create')
  // create(@Body() createPermissionDto: CreatePermissionDto) {
  //   return this.permissionsService.create(createPermissionDto);
  // }

  // @Get()
  // @Permissions('permissions.view')
  // findAll(@Query('guardName') guardName?: string) {
  //   return this.permissionsService.findAll(guardName);
  // }

  // @Get(':id')
  // @Permissions('permissions.view')
  // findOne(@Param('id') id: string) {
  //   return this.permissionsService.findOne(id);
  // }

  // @Delete(':id')
  // @Permissions('permissions.delete')
  // remove(@Param('id') id: string) {
  //   return this.permissionsService.remove(id);
  // }
}
