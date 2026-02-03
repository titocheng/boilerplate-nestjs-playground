import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { DrizzleService } from '../drizzle/drizzle.service';
import { MailService } from '../mail/mail.service';
import * as bcrypt from 'bcrypt';
import { eq, or, ilike, and, desc } from 'drizzle-orm';
import { users, refreshTokens, mfaBackupCodes } from '../drizzle/schema';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateUserAdminDto } from './dto/update-user-admin.dto';

@Injectable()
export class UsersService {
  constructor(
    private drizzle: DrizzleService,
    private mailService: MailService,
  ) {}

  async getProfile(userId: string) {
    const [user] = await this.drizzle.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isEmailVerified: users.isEmailVerified,
        isActive: users.isActive,
        role: users.role,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async updateProfile(userId: string, updateProfileDto: UpdateProfileDto) {
    const [user] = await this.drizzle.db
      .update(users)
      .set({ ...updateProfileDto, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isEmailVerified: users.isEmailVerified,
        role: users.role,
        updatedAt: users.updatedAt,
      });

    return {
      message: 'Profile updated successfully',
      user,
    };
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    const [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify current password
    const isPasswordValid = await bcrypt.compare(
      changePasswordDto.currentPassword,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(changePasswordDto.newPassword, 12);

    // Update password
    await this.drizzle.db
      .update(users)
      .set({ password: hashedPassword })
      .where(eq(users.id, userId));

    // Send notification email
    await this.mailService.sendPasswordChangedNotification(user.email);

    return { message: 'Password changed successfully' };
  }

  async deleteAccount(userId: string, password: string) {
    const [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Password is incorrect');
    }

    // Delete user (cascade will delete related records)
    await this.drizzle.db
      .delete(users)
      .where(eq(users.id, userId));

    return { message: 'Account deleted successfully' };
  }

  // Admin methods
  async getAllUsers(page = 1, limit = 10, search?: string) {
    const skip = (page - 1) * limit;

    const whereCondition = search
      ? or(
          ilike(users.email, `%${search}%`),
          ilike(users.firstName, `%${search}%`),
          ilike(users.lastName, `%${search}%`),
        )
      : undefined;

    const [usersList, totalResult] = await Promise.all([
      this.drizzle.db
        .select({
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
          isEmailVerified: users.isEmailVerified,
          isActive: users.isActive,
          role: users.role,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(whereCondition)
        .limit(limit)
        .offset(skip)
        .orderBy(desc(users.createdAt)),
      whereCondition
        ? this.drizzle.db
            .select()
            .from(users)
            .where(whereCondition)
            .then((r) => r.length)
        : this.drizzle.db
            .select()
            .from(users)
            .then((r) => r.length),
    ]);

    return {
      users: usersList,
      pagination: {
        total: totalResult,
        page,
        limit,
        totalPages: Math.ceil(totalResult / limit),
      },
    };
  }

  async getUserById(userId: string) {
    const [user] = await this.drizzle.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isEmailVerified: users.isEmailVerified,
        isActive: users.isActive,
        role: users.role,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async updateUser(userId: string, updateUserDto: UpdateUserAdminDto) {
    const [user] = await this.drizzle.db
      .update(users)
      .set({ ...updateUserDto, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isEmailVerified: users.isEmailVerified,
        isActive: users.isActive,
        role: users.role,
        updatedAt: users.updatedAt,
      });

    return {
      message: 'User updated successfully',
      user,
    };
  }

  async deactivateUser(userId: string) {
    const [user] = await this.drizzle.db
      .update(users)
      .set({ isActive: false })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        isActive: users.isActive,
      });

    // Invalidate all refresh tokens
    await this.drizzle.db
      .delete(refreshTokens)
      .where(eq(refreshTokens.userId, userId));

    return {
      message: 'User deactivated successfully',
      user,
    };
  }

  async deleteUser(userId: string) {
    await this.drizzle.db
      .delete(users)
      .where(eq(users.id, userId));

    return { message: 'User deleted successfully' };
  }

  // Admin MFA Management
  async getUserMfaStatus(userId: string) {
    const [user] = await this.drizzle.db
      .select({
        id: users.id,
        email: users.email,
        mfaEnabled: users.mfaEnabled,
        mfaMethod: users.mfaMethod,
        totpVerified: users.totpVerified,
        emailMfaEnabled: users.emailMfaEnabled,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const backupCodesResult = await this.drizzle.db
      .select()
      .from(mfaBackupCodes)
      .where(and(eq(mfaBackupCodes.userId, userId), eq(mfaBackupCodes.used, false)));
    const backupCodesCount = backupCodesResult.length;

    return {
      ...user,
      backupCodesRemaining: backupCodesCount,
    };
  }

  async resetUserMfa(userId: string) {
    const [user] = await this.drizzle.db
      .select({
        email: users.email,
        mfaEnabled: users.mfaEnabled,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.mfaEnabled) {
      throw new BadRequestException('User does not have MFA enabled');
    }

    // Disable MFA
    await this.drizzle.db
      .update(users)
      .set({
        mfaEnabled: false,
        mfaMethod: 'NONE',
        totpSecret: null,
        totpVerified: false,
        emailMfaEnabled: false,
      })
      .where(eq(users.id, userId));

    // Delete backup codes
    await this.drizzle.db
      .delete(mfaBackupCodes)
      .where(eq(mfaBackupCodes.userId, userId));

    // Send notification email
    await this.mailService.sendMfaResetNotification(user.email);

    return {
      message: 'MFA reset successfully for user',
    };
  }
}

