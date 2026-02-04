import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Query,
} from '@nestjs/common';
import { RolesService } from './roles.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { AssignPermissionsToRoleDto } from './dto/assign-role.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { Permissions } from '../decorators/permissions.decorator';
import { PermissionsGuard } from '../guards/permissions.guard';

@Controller('roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  // @Post()
  // @Permissions('roles.create')
  // create(@Body() createRoleDto: CreateRoleDto) {
  //   return this.rolesService.create(createRoleDto);
  // }

  // @Get()
  // @Permissions('roles.view')
  // findAll(@Query('guardName') guardName?: string) {
  //   return this.rolesService.findAll(guardName);
  // }

  // @Get(':id')
  // @Permissions('roles.view')
  // findOne(@Param('id') id: string) {
  //   return this.rolesService.findOne(id);
  // }

  // @Get(':id/permissions')
  // @Permissions('roles.view')
  // getRoleWithPermissions(@Param('id') id: string) {
  //   return this.rolesService.getRoleWithPermissions(id);
  // }

  // @Patch(':id')
  // @Permissions('roles.update')
  // update(@Param('id') id: string, @Body() updateRoleDto: UpdateRoleDto) {
  //   return this.rolesService.update(id, updateRoleDto);
  // }

  // @Post(':id/permissions')
  // @Permissions('roles.assign')
  // assignPermissions(
  //   @Param('id') id: string,
  //   @Body() assignPermissionsDto: AssignPermissionsToRoleDto,
  // ) {
  //   return this.rolesService.assignPermissionsToRole(id, assignPermissionsDto.permissionIds);
  // }

  // @Delete(':id')
  // @Permissions('roles.delete')
  // remove(@Param('id') id: string) {
  //   return this.rolesService.remove(id);
  // }
}
