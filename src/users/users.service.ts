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

@Injectable()
export class UsersService {
  constructor(
    private userRepository: UserRepository,
    private refreshTokenRepository: RefreshTokenRepository,
    private mfaBackupCodeRepository: MfaBackupCodeRepository,
    private mailService: MailService,
    private roleRepository: RoleRepository,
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
}
