import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { UpdateUserAdminDto } from './dto/update-user-admin.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacRolesGuard } from '../rbac/guards/rbac-roles.guard';
import { RbacRoles } from '../rbac/decorators/rbac-roles.decorator';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(ThrottlerGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({ status: 200, description: 'User profile retrieved' })
  async getProfile(@CurrentUser('id') userId: string) {
    return this.usersService.getProfile(userId);
  }

  @Patch('update')
  @ApiOperation({ summary: 'Update current user profile' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() updateProfileDto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(userId, updateProfileDto);
  }

  @Patch('change-password')
  @ApiOperation({ summary: 'Change password' })
  @ApiResponse({ status: 200, description: 'Password changed successfully' })
  @ApiResponse({ status: 401, description: 'Current password is incorrect' })
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body() changePasswordDto: ChangePasswordDto,
  ) {
    return this.usersService.changePassword(userId, changePasswordDto);
  }

  @Delete('delete')
  @ApiOperation({ summary: 'Delete account' })
  @ApiResponse({ status: 200, description: 'Account deleted successfully' })
  @ApiResponse({ status: 401, description: 'Password is incorrect' })
  async deleteAccount(
    @CurrentUser('id') userId: string,
    @Body() deleteAccountDto: DeleteAccountDto,
  ) {
    return this.usersService.deleteAccount(userId, deleteAccountDto.password);
  }

  // Admin endpoints
  @Get()
  @SkipThrottle()
  @UseGuards(JwtAuthGuard, RbacRolesGuard)
  @RbacRoles('admin', 'super_admin')
  @ApiOperation({ summary: 'Get all users (Admin only)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Users retrieved successfully' })
  async getAllUsers(
    @CurrentUser('id') currentUserId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.usersService.getAllUsers(
      currentUserId,
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 10,
      search,
    );
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RbacRolesGuard)
  @RbacRoles('admin', 'super_admin')
  @ApiOperation({ summary: 'Get user by ID (Admin only)' })
  @ApiResponse({ status: 200, description: 'User retrieved successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async getUserById(@Param('id') userId: string) {
    return this.usersService.getUserById(userId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RbacRolesGuard)
  @RbacRoles('admin', 'super_admin')
  @ApiOperation({ summary: 'Update user (Admin only)' })
  @ApiResponse({ status: 200, description: 'User updated successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async updateUser(@Param('id') userId: string, @Body() updateUserDto: UpdateUserAdminDto) {
    return this.usersService.updateUser(userId, updateUserDto);
  }

  @Patch(':id/deactivate')
  @UseGuards(JwtAuthGuard, RbacRolesGuard)
  @RbacRoles('admin', 'super_admin')
  @ApiOperation({ summary: 'Deactivate user (Admin only)' })
  @ApiResponse({ status: 200, description: 'User deactivated successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async deactivateUser(@Param('id') userId: string) {
    return this.usersService.deactivateUser(userId);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RbacRolesGuard)
  @RbacRoles('admin', 'super_admin')
  @ApiOperation({ summary: 'Delete user (Admin only)' })
  @ApiResponse({ status: 200, description: 'User deleted successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async deleteUser(@Param('id') userId: string) {
    return this.usersService.deleteUser(userId);
  }

  @Get(':id/mfa')
  @UseGuards(JwtAuthGuard, RbacRolesGuard)
  @RbacRoles('admin', 'super_admin')
  @ApiOperation({ summary: 'Get user MFA status (Admin only)' })
  @ApiResponse({ status: 200, description: 'MFA status retrieved' })
  async getUserMfaStatus(@Param('id') userId: string) {
    return this.usersService.getUserMfaStatus(userId);
  }

  @Post(':id/mfa/reset')
  @UseGuards(JwtAuthGuard, RbacRolesGuard)
  @RbacRoles('admin', 'super_admin')
  @ApiOperation({ summary: 'Reset user MFA (Admin only)' })
  @ApiResponse({ status: 200, description: 'MFA reset successfully' })
  async resetUserMfa(@Param('id') userId: string) {
    return this.usersService.resetUserMfa(userId);
  }

  @Post('create')
  @UseGuards(JwtAuthGuard, RbacRolesGuard)
  @RbacRoles('admin', 'super_admin')
  @ApiOperation({ summary: 'Create a new user (Admin only)' })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request - validation error or user exists' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async createUser(@CurrentUser('id') currentUserId: string, @Body() createUserDto: CreateUserDto) {
    return this.usersService.createUser(currentUserId, createUserDto);
  }
}
