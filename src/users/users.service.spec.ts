import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service';
import { UserRepository } from '../repositories/user.repository';
import { RefreshTokenRepository } from '../repositories/refresh-token.repository';
import { MfaBackupCodeRepository } from '../repositories/mfa-backup-code.repository';
import { MailService } from '../mail/mail.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateUserAdminDto } from './dto/update-user-admin.dto';

jest.mock('bcrypt');

describe('UsersService', () => {
  let service: UsersService;
  let userRepository: jest.Mocked<UserRepository>;
  let refreshTokenRepository: jest.Mocked<RefreshTokenRepository>;
  let mfaBackupCodeRepository: jest.Mocked<MfaBackupCodeRepository>;
  let mailService: jest.Mocked<MailService>;

  const mockUserRepository = {
    getProfileById: jest.fn(),
    updateById: jest.fn(),
    findById: jest.fn(),
    updatePassword: jest.fn(),
    delete: jest.fn(),
    findAll: jest.fn(),
    deactivate: jest.fn(),
    getMfaFieldsById: jest.fn(),
    setMfaSettings: jest.fn(),
  };

  const mockRefreshTokenRepository = {
    deleteByUserId: jest.fn(),
  };

  const mockMfaBackupCodeRepository = {
    countUnusedByUserId: jest.fn(),
    deleteByUserId: jest.fn(),
  };

  const mockMailService = {
    sendMfaResetNotification: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: UserRepository,
          useValue: mockUserRepository,
        },
        {
          provide: RefreshTokenRepository,
          useValue: mockRefreshTokenRepository,
        },
        {
          provide: MfaBackupCodeRepository,
          useValue: mockMfaBackupCodeRepository,
        },
        {
          provide: MailService,
          useValue: mockMailService,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    userRepository = module.get(UserRepository);
    refreshTokenRepository = module.get(RefreshTokenRepository);
    mfaBackupCodeRepository = module.get(MfaBackupCodeRepository);
    mailService = module.get(MailService);
    jest.clearAllMocks();
    (bcrypt.compare as jest.Mock).mockReset();
    (bcrypt.hash as jest.Mock).mockReset();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getProfile', () => {
    it('should return user profile', async () => {
      const mockUser = { id: '1', email: 'test@example.com', firstName: 'John', lastName: 'Doe' };
      mockUserRepository.getProfileById.mockResolvedValue(mockUser);

      const result = await service.getProfile('1');

      expect(result).toEqual(mockUser);
      expect(mockUserRepository.getProfileById).toHaveBeenCalledWith('1');
    });

    it('should throw NotFoundException when user not found', async () => {
      mockUserRepository.getProfileById.mockResolvedValue(null);

      await expect(service.getProfile('1')).rejects.toThrow(NotFoundException);
      await expect(service.getProfile('1')).rejects.toThrow('User not found');
    });
  });

  describe('updateProfile', () => {
    it('should update user profile', async () => {
      const updateProfileDto: UpdateProfileDto = { firstName: 'Jane', lastName: 'Smith' };
      const mockUser = { id: '1', email: 'test@example.com', firstName: 'Jane', lastName: 'Smith' };
      mockUserRepository.updateById.mockResolvedValue(mockUser);

      const result = await service.updateProfile('1', updateProfileDto);

      expect(result).toEqual({
        message: 'Profile updated successfully',
        user: mockUser,
      });
      expect(mockUserRepository.updateById).toHaveBeenCalledWith('1', updateProfileDto);
    });
  });

  describe('changePassword', () => {
    it('should change password successfully', async () => {
      const changePasswordDto: ChangePasswordDto = {
        currentPassword: 'OldPassword123!',
        newPassword: 'NewPassword123!',
        confirmNewPassword: 'NewPassword123!',
      };
      const mockUser = {
        id: '1',
        email: 'test@example.com',
        password: '$2b$12$hashedpassword123',
      };
      const hashedNewPassword = '$2b$12$newhashedpassword456';

      mockUserRepository.findById.mockResolvedValue(mockUser);
      mockUserRepository.updatePassword.mockResolvedValue(undefined);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue(hashedNewPassword);

      const result = await service.changePassword('1', changePasswordDto);

      expect(result).toEqual({ message: 'Password changed successfully' });
      expect(bcrypt.compare).toHaveBeenCalledWith('OldPassword123!', mockUser.password);
      expect(bcrypt.hash).toHaveBeenCalledWith('NewPassword123!', 12);
      expect(mockUserRepository.updatePassword).toHaveBeenCalledWith('1', hashedNewPassword);
    });

    it('should throw NotFoundException when user not found', async () => {
      const changePasswordDto: ChangePasswordDto = {
        currentPassword: 'OldPassword123!',
        newPassword: 'NewPassword123!',
        confirmNewPassword: 'NewPassword123!',
      };
      mockUserRepository.findById.mockResolvedValue(null);

      await expect(service.changePassword('1', changePasswordDto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw UnauthorizedException when current password is incorrect', async () => {
      const changePasswordDto: ChangePasswordDto = {
        currentPassword: 'WrongPassword123!',
        newPassword: 'NewPassword123!',
        confirmNewPassword: 'NewPassword123!',
      };
      const mockUser = {
        id: '1',
        email: 'test@example.com',
        password: '$2b$12$hashedpassword123',
      };

      mockUserRepository.findById.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.changePassword('1', changePasswordDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.changePassword('1', changePasswordDto)).rejects.toThrow(
        'Current password is incorrect',
      );
    });
  });

  describe('deleteAccount', () => {
    it('should delete account successfully', async () => {
      const mockUser = {
        id: '1',
        email: 'test@example.com',
        password: '$2b$12$hashedpassword123',
      };

      mockUserRepository.findById.mockResolvedValue(mockUser);
      mockUserRepository.delete.mockResolvedValue(undefined);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.deleteAccount('1', 'Password123!');

      expect(result).toEqual({ message: 'Account deleted successfully' });
      expect(bcrypt.compare).toHaveBeenCalledWith('Password123!', mockUser.password);
      expect(mockUserRepository.delete).toHaveBeenCalledWith('1');
    });

    it('should throw NotFoundException when user not found', async () => {
      mockUserRepository.findById.mockResolvedValue(null);

      await expect(service.deleteAccount('1', 'Password123!')).rejects.toThrow(NotFoundException);
    });

    it('should throw UnauthorizedException when password is incorrect', async () => {
      const mockUser = {
        id: '1',
        email: 'test@example.com',
        password: '$2b$12$hashedpassword123',
      };

      mockUserRepository.findById.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.deleteAccount('1', 'WrongPassword123!')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('getAllUsers', () => {
    it('should return paginated users', async () => {
      const mockUsers = [
        { id: '1', email: 'test1@example.com' },
        { id: '2', email: 'test2@example.com' },
      ];
      mockUserRepository.findAll.mockResolvedValue({
        users: mockUsers,
        total: 2,
      });

      const result = await service.getAllUsers(1, 10);

      expect(result).toEqual({
        users: mockUsers,
        pagination: {
          total: 2,
          page: 1,
          limit: 10,
          totalPages: 1,
        },
      });
      expect(mockUserRepository.findAll).toHaveBeenCalledWith({
        page: 1,
        limit: 10,
        search: undefined,
      });
    });

    it('should return paginated users with search', async () => {
      const mockUsers = [{ id: '1', email: 'test1@example.com' }];
      mockUserRepository.findAll.mockResolvedValue({
        users: mockUsers,
        total: 1,
      });

      const result = await service.getAllUsers(1, 10, 'test');

      expect(result.users).toEqual(mockUsers);
      expect(mockUserRepository.findAll).toHaveBeenCalledWith({
        page: 1,
        limit: 10,
        search: 'test',
      });
    });
  });

  describe('getUserById', () => {
    it('should return user by id', async () => {
      const mockUser = { id: '1', email: 'test@example.com' };
      mockUserRepository.getProfileById.mockResolvedValue(mockUser);

      const result = await service.getUserById('1');

      expect(result).toEqual(mockUser);
    });

    it('should throw NotFoundException when user not found', async () => {
      mockUserRepository.getProfileById.mockResolvedValue(null);

      await expect(service.getUserById('1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateUser', () => {
    it('should update user successfully', async () => {
      const updateUserDto: UpdateUserAdminDto = {
        firstName: 'Updated',
        isActive: true,
      };
      const mockUser = { id: '1', email: 'test@example.com', firstName: 'Updated' };
      mockUserRepository.updateById.mockResolvedValue(mockUser);

      const result = await service.updateUser('1', updateUserDto);

      expect(result).toEqual({
        message: 'User updated successfully',
        user: mockUser,
      });
      expect(mockUserRepository.updateById).toHaveBeenCalledWith('1', updateUserDto);
    });
  });

  describe('deactivateUser', () => {
    it('should deactivate user and invalidate refresh tokens', async () => {
      const mockUser = { id: '1', email: 'test@example.com', isActive: false };
      mockUserRepository.deactivate.mockResolvedValue(mockUser);
      mockRefreshTokenRepository.deleteByUserId.mockResolvedValue(undefined);

      const result = await service.deactivateUser('1');

      expect(result).toEqual({
        message: 'User deactivated successfully',
        user: mockUser,
      });
      expect(mockUserRepository.deactivate).toHaveBeenCalledWith('1');
      expect(mockRefreshTokenRepository.deleteByUserId).toHaveBeenCalledWith('1');
    });
  });

  describe('deleteUser', () => {
    it('should delete user successfully', async () => {
      mockUserRepository.delete.mockResolvedValue(undefined);

      const result = await service.deleteUser('1');

      expect(result).toEqual({ message: 'User deleted successfully' });
      expect(mockUserRepository.delete).toHaveBeenCalledWith('1');
    });
  });

  describe('getUserMfaStatus', () => {
    it('should return user MFA status', async () => {
      const mockUser = { id: '1', mfaEnabled: true, mfaMethod: 'TOTP' };
      mockUserRepository.getMfaFieldsById.mockResolvedValue(mockUser);
      mockMfaBackupCodeRepository.countUnusedByUserId.mockResolvedValue(5);

      const result = await service.getUserMfaStatus('1');

      expect(result).toEqual({
        ...mockUser,
        backupCodesRemaining: 5,
      });
      expect(mockMfaBackupCodeRepository.countUnusedByUserId).toHaveBeenCalledWith('1');
    });

    it('should throw NotFoundException when user not found', async () => {
      mockUserRepository.getMfaFieldsById.mockResolvedValue(null);

      await expect(service.getUserMfaStatus('1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('resetUserMfa', () => {
    it('should reset user MFA successfully', async () => {
      const mockUser = {
        id: '1',
        email: 'test@example.com',
        mfaEnabled: true,
        mfaMethod: 'TOTP',
      };
      mockUserRepository.getMfaFieldsById.mockResolvedValue(mockUser);
      mockUserRepository.setMfaSettings.mockResolvedValue(undefined);
      mockMfaBackupCodeRepository.deleteByUserId.mockResolvedValue(undefined);
      mockMailService.sendMfaResetNotification.mockResolvedValue(undefined);

      const result = await service.resetUserMfa('1');

      expect(result).toEqual({
        message: 'MFA reset successfully for user',
      });
      expect(mockUserRepository.setMfaSettings).toHaveBeenCalledWith('1', {
        mfaEnabled: false,
        mfaMethod: 'NONE',
        totpSecret: null,
        totpVerified: false,
        emailMfaEnabled: false,
      });
      expect(mockMfaBackupCodeRepository.deleteByUserId).toHaveBeenCalledWith('1');
      expect(mockMailService.sendMfaResetNotification).toHaveBeenCalledWith('test@example.com');
    });

    it('should throw NotFoundException when user not found', async () => {
      mockUserRepository.getMfaFieldsById.mockResolvedValue(null);

      await expect(service.resetUserMfa('1')).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when MFA is not enabled', async () => {
      const mockUser = {
        id: '1',
        email: 'test@example.com',
        mfaEnabled: false,
      };
      mockUserRepository.getMfaFieldsById.mockResolvedValue(mockUser);

      await expect(service.resetUserMfa('1')).rejects.toThrow(BadRequestException);
      await expect(service.resetUserMfa('1')).rejects.toThrow('User does not have MFA enabled');
    });
  });
});
