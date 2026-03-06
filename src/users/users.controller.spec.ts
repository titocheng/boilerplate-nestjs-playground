import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { UpdateUserAdminDto } from './dto/update-user-admin.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacRolesGuard } from '../rbac/guards/rbac-roles.guard';

describe('UsersController', () => {
  let controller: UsersController;
  let service: jest.Mocked<UsersService>;

  const mockUsersService = {
    getProfile: jest.fn(),
    updateProfile: jest.fn(),
    changePassword: jest.fn(),
    deleteAccount: jest.fn(),
    getAllUsers: jest.fn(),
    getUserById: jest.fn(),
    updateUser: jest.fn(),
    deactivateUser: jest.fn(),
    deleteUser: jest.fn(),
    getUserMfaStatus: jest.fn(),
    resetUserMfa: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RbacRolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<UsersController>(UsersController);
    service = module.get(UsersService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getProfile', () => {
    it('should return current user profile', async () => {
      const mockUser = { id: '1', email: 'test@example.com', firstName: 'John', lastName: 'Doe' };
      mockUsersService.getProfile.mockResolvedValue(mockUser);

      const result = await controller.getProfile('1');

      expect(result).toEqual(mockUser);
      expect(mockUsersService.getProfile).toHaveBeenCalledWith('1');
    });
  });

  describe('updateProfile', () => {
    it('should update current user profile', async () => {
      const updateProfileDto: UpdateProfileDto = { firstName: 'Jane', lastName: 'Smith' };
      const mockUser = { id: '1', email: 'test@example.com', firstName: 'Jane', lastName: 'Smith' };
      const expectedResponse = {
        message: 'Profile updated successfully',
        user: mockUser,
      };
      mockUsersService.updateProfile.mockResolvedValue(expectedResponse);

      const result = await controller.updateProfile('1', updateProfileDto);

      expect(result).toEqual(expectedResponse);
      expect(mockUsersService.updateProfile).toHaveBeenCalledWith('1', updateProfileDto);
    });
  });

  describe('changePassword', () => {
    it('should change password successfully', async () => {
      const changePasswordDto: ChangePasswordDto = {
        currentPassword: 'OldPassword123!',
        newPassword: 'NewPassword123!',
        confirmNewPassword: 'NewPassword123!',
      };
      const expectedResponse = { message: 'Password changed successfully' };
      mockUsersService.changePassword.mockResolvedValue(expectedResponse);

      const result = await controller.changePassword('1', changePasswordDto);

      expect(result).toEqual(expectedResponse);
      expect(mockUsersService.changePassword).toHaveBeenCalledWith('1', changePasswordDto);
    });
  });

  describe('deleteAccount', () => {
    it('should delete account successfully', async () => {
      const deleteAccountDto: DeleteAccountDto = { password: 'Password123!' };
      const expectedResponse = { message: 'Account deleted successfully' };
      mockUsersService.deleteAccount.mockResolvedValue(expectedResponse);

      const result = await controller.deleteAccount('1', deleteAccountDto);

      expect(result).toEqual(expectedResponse);
      expect(mockUsersService.deleteAccount).toHaveBeenCalledWith('1', deleteAccountDto.password);
    });
  });

  describe('getAllUsers', () => {
    it('should return all users without query params', async () => {
      const mockUsers = [
        { id: '1', email: 'test1@example.com' },
        { id: '2', email: 'test2@example.com' },
      ];
      const expectedResponse = {
        users: mockUsers,
        pagination: {
          total: 2,
          page: 1,
          limit: 10,
          totalPages: 1,
        },
      };
      mockUsersService.getAllUsers.mockResolvedValue(expectedResponse);

      const result = await controller.getAllUsers('user-id', '1', '10', undefined);

      expect(result).toEqual(expectedResponse);
      expect(mockUsersService.getAllUsers).toHaveBeenCalledWith(1, 10, undefined);
    });

    it('should return all users with query params', async () => {
      const mockUsers = [{ id: '1', email: 'test1@example.com' }];
      const expectedResponse = {
        users: mockUsers,
        pagination: {
          total: 1,
          page: 2,
          limit: 5,
          totalPages: 1,
        },
      };
      mockUsersService.getAllUsers.mockResolvedValue(expectedResponse);

      const result = await controller.getAllUsers('user-id', '2', '5', 'test');

      expect(result).toEqual(expectedResponse);
      expect(mockUsersService.getAllUsers).toHaveBeenCalledWith(2, 5, 'test');
    });
  });

  describe('getUserById', () => {
    it('should return user by id', async () => {
      const mockUser = { id: '1', email: 'test@example.com' };
      mockUsersService.getUserById.mockResolvedValue(mockUser);

      const result = await controller.getUserById('1');

      expect(result).toEqual(mockUser);
      expect(mockUsersService.getUserById).toHaveBeenCalledWith('1');
    });
  });

  describe('updateUser', () => {
    it('should update user successfully', async () => {
      const updateUserDto: UpdateUserAdminDto = {
        firstName: 'Updated',
        isActive: true,
        isEmailVerified: true,
      };
      const mockUser = { id: '1', email: 'test@example.com', firstName: 'Updated' };
      const expectedResponse = {
        message: 'User updated successfully',
        user: mockUser,
      };
      mockUsersService.updateUser.mockResolvedValue(expectedResponse);

      const result = await controller.updateUser('1', updateUserDto);

      expect(result).toEqual(expectedResponse);
      expect(mockUsersService.updateUser).toHaveBeenCalledWith('1', updateUserDto);
    });
  });

  describe('deactivateUser', () => {
    it('should deactivate user successfully', async () => {
      const mockUser = { id: '1', email: 'test@example.com', isActive: false };
      const expectedResponse = {
        message: 'User deactivated successfully',
        user: mockUser,
      };
      mockUsersService.deactivateUser.mockResolvedValue(expectedResponse);

      const result = await controller.deactivateUser('1');

      expect(result).toEqual(expectedResponse);
      expect(mockUsersService.deactivateUser).toHaveBeenCalledWith('1');
    });
  });

  describe('deleteUser', () => {
    it('should delete user successfully', async () => {
      const expectedResponse = { message: 'User deleted successfully' };
      mockUsersService.deleteUser.mockResolvedValue(expectedResponse);

      const result = await controller.deleteUser('1');

      expect(result).toEqual(expectedResponse);
      expect(mockUsersService.deleteUser).toHaveBeenCalledWith('1');
    });
  });

  describe('getUserMfaStatus', () => {
    it('should return user MFA status', async () => {
      const mockMfaStatus = {
        id: '1',
        mfaEnabled: true,
        mfaMethod: 'TOTP',
        backupCodesRemaining: 5,
      };
      mockUsersService.getUserMfaStatus.mockResolvedValue(mockMfaStatus);

      const result = await controller.getUserMfaStatus('1');

      expect(result).toEqual(mockMfaStatus);
      expect(mockUsersService.getUserMfaStatus).toHaveBeenCalledWith('1');
    });
  });

  describe('resetUserMfa', () => {
    it('should reset user MFA successfully', async () => {
      const expectedResponse = { message: 'MFA reset successfully for user' };
      mockUsersService.resetUserMfa.mockResolvedValue(expectedResponse);

      const result = await controller.resetUserMfa('1');

      expect(result).toEqual(expectedResponse);
      expect(mockUsersService.resetUserMfa).toHaveBeenCalledWith('1');
    });
  });
});
