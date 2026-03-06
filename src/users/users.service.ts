import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import * as bcrypt from 'bcrypt';
import { UserRepository } from '../repositories/user.repository';
import { RefreshTokenRepository } from '../repositories/refresh-token.repository';
import { MfaBackupCodeRepository } from '../repositories/mfa-backup-code.repository';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateUserAdminDto } from './dto/update-user-admin.dto';
import { RoleRepository } from '../repositories/role.repository';
import { RbacService } from '../rbac/rbac.service';
import { ActivityLoggerService } from '../activity-logger/activity-logger.service';
import { v4 as uuidv4 } from 'uuid';
import { CreateUserDto } from './dto/create-user.dto';
import { Roles } from '../rbac/constants/roles';

@Injectable()
export class UsersService {
  constructor(
    private userRepository: UserRepository,
    private refreshTokenRepository: RefreshTokenRepository,
    private mfaBackupCodeRepository: MfaBackupCodeRepository,
    private mailService: MailService,
    private roleRepository: RoleRepository,
    private rbacService: RbacService,
    private activityLogger: ActivityLoggerService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.userRepository.getProfileById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      user,
      message: 'Profile retrieved successfully',
    };
  }

  async updateProfile(userId: string, updateProfileDto: UpdateProfileDto) {
    const user = await this.userRepository.updateById(userId, updateProfileDto);

    return {
      message: 'Profile updated successfully',
      user,
    };
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify current password
    const isPasswordValid = await bcrypt.compare(changePasswordDto.currentPassword, user.password);

    if (!isPasswordValid) {
      throw new BadRequestException({
        errors: { currentPassword: 'Current password is incorrect' },
      });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(changePasswordDto.newPassword, 12);

    // Update password
    await this.userRepository.updatePassword(userId, hashedPassword);

    // Send notification email
    // await this.mailService.sendPasswordChangedNotification(user.email);

    return { message: 'Password changed successfully' };
  }

  async deleteAccount(userId: string, password: string) {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new BadRequestException({ errors: { password: 'Password is incorrect' } });
    }

    // Delete user (cascade will delete related records)
    await this.userRepository.delete(userId);

    return { message: 'Account deleted successfully' };
  }

  // Admin methods
  async getAllUsers(currentUserId: string, page = 1, limit = 10, search?: string) {
    const result = await this.userRepository.findAll({
      page,
      limit,
      search,
      excludeUserId: currentUserId,
      excludeSuperAdmins: true, // Exclude super admins by default for admin users
    });

    const roles = await Promise.all(
      result.users.map(async (user) => {
        const roles = await this.roleRepository.getModelRoles(user.id);
        return roles.map((role) => role.name);
      }),
    );

    return {
      users: result.users.map((user, index) => ({
        ...user,
        roles: roles[index].join(', '),
      })),
      total: result.total,
      page,
      limit,
    };
  }

  async getUserById(userId: string) {
    const user = await this.userRepository.getProfileById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async updateUser(userId: string, updateUserDto: UpdateUserAdminDto) {
    const user = await this.userRepository.updateById(userId, updateUserDto);

    return {
      message: 'User updated successfully',
      user,
    };
  }

  async deactivateUser(userId: string) {
    const user = await this.userRepository.deactivate(userId);

    // Invalidate all refresh tokens
    await this.refreshTokenRepository.deleteByUserId(userId);

    return {
      message: 'User deactivated successfully',
      user,
    };
  }

  async deleteUser(userId: string) {
    await this.userRepository.delete(userId);

    return { message: 'User deleted successfully' };
  }

  // Admin MFA Management
  async getUserMfaStatus(userId: string) {
    const user = await this.userRepository.getMfaFieldsById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const backupCodesCount = await this.mfaBackupCodeRepository.countUnusedByUserId(userId);

    return {
      ...user,
      backupCodesRemaining: backupCodesCount,
    };
  }

  async resetUserMfa(userId: string) {
    const user = await this.userRepository.getMfaFieldsById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.mfaEnabled) {
      throw new BadRequestException('User does not have MFA enabled');
    }

    // Disable MFA
    await this.userRepository.setMfaSettings(userId, {
      mfaEnabled: false,
      mfaMethod: 'NONE',
      totpSecret: null,
      totpVerified: false,
      emailMfaEnabled: false,
    });

    // Delete backup codes
    await this.mfaBackupCodeRepository.deleteByUserId(userId);

    // Send notification email
    await this.mailService.sendMfaResetNotification(user.email);

    return {
      message: 'MFA reset successfully for user',
    };
  }

  async createUser(currentUserId: string, createUserDto: CreateUserDto) {
    // Check if current user has permission to create users with specified roles
    const currentUserRoles = await this.roleRepository.getModelRoles(currentUserId);
    const currentUserRoleNames = currentUserRoles.map((r) => r.name);

    const isSuperAdmin = currentUserRoleNames.includes('super_admin');
    const isAdmin = currentUserRoleNames.includes('admin');

    if (!isSuperAdmin && !isAdmin) {
      throw new UnauthorizedException('Insufficient permissions to create users');
    }

    // Target roles cannot include admin/super_admin unless creator is super_admin
    if (createUserDto.roles) {
      const hasRestrictedRoles = createUserDto.roles.some((r) =>
        ['admin', 'super_admin'].includes(r),
      );

      if (hasRestrictedRoles && !isSuperAdmin) {
        throw new BadRequestException('Only super_admin can assign admin or super_admin roles');
      }
    }

    // Check if user already exists
    const existingUser = await this.userRepository.findByEmail(createUserDto.email);
    if (existingUser) {
      throw new BadRequestException('User with this email already exists');
    }

    // Generate password if not provided
    const tempPassword = createUserDto.password || this.generateTempPassword();
    const hashedPassword = await bcrypt.hash(tempPassword, 12);

    // Create user
    const userId = uuidv4();
    const newUser = await this.userRepository.create({
      id: userId,
      email: createUserDto.email,
      password: hashedPassword,
      firstName: createUserDto.firstName || null,
      lastName: createUserDto.lastName || null,
    });

    // Assign default 'user' role if none specified
    const rolesToAssign = createUserDto.roles?.length > 0 ? createUserDto.roles : [Roles.USER];

    // Assign roles
    await this.rbacService.syncRoles(rolesToAssign.join(','), userId);

    // Send welcome email if requested
    if (createUserDto.sendWelcomeEmail) {
      await this.mailService.sendWelcomeEmail(newUser.email, tempPassword);
    }

    // Log activity
    await this.activityLogger.logAuthEvent({
      username: newUser.email,
      ipAddress: '',
      userAgent: '',
      eventType: 'USER_CREATED',
      loginType: 'admin_creation',
      status: 'success',
      metadata: {
        roles: rolesToAssign,
        sentWelcomeEmail: createUserDto.sendWelcomeEmail,
      },
    });

    return {
      message: 'User created successfully',
      user: {
        id: newUser.id,
        email: newUser.email,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        roles: rolesToAssign,
      },
      password: !createUserDto.password ? tempPassword : undefined, // Only return if auto-generated
    };
  }

  private generateTempPassword(): string {
    const length = 12;
    const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < length; i++) {
      password += charset.charAt(Math.floor(Math.random() * charset.length));
    }
    return password;
  }
}
