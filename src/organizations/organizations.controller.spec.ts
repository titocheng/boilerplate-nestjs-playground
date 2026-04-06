import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ThrottlerGuard } from '@nestjs/throttler';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { InviteMemberDto, OrganizationRole } from './dto/invite-member.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';

describe('OrganizationsController', () => {
  let controller: OrganizationsController;
  let mockOrganizationsService: any;

  const mockUserId = 'user-123';
  const mockOrgId = 'org-123';
  const mockMemberId = 'member-456';

  beforeEach(async () => {
    mockOrganizationsService = {
      createOrganization: jest.fn(),
      getUserOrganizations: jest.fn(),
      getAllOrganizations: jest.fn(),
      getOrganization: jest.fn(),
      updateOrganization: jest.fn(),
      deleteOrganization: jest.fn(),
      inviteMember: jest.fn(),
      acceptInvitation: jest.fn(),
      removeMember: jest.fn(),
      updateMemberRole: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrganizationsController],
      providers: [
        {
          provide: OrganizationsService,
          useValue: mockOrganizationsService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<OrganizationsController>(OrganizationsController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createOrganization', () => {
    it('should create organization', async () => {
      const createDto: CreateOrganizationDto = {
        name: 'Test Organization',
        slug: 'test-org',
      };

      mockOrganizationsService.createOrganization.mockResolvedValue({
        message: 'Organization created successfully',
        organization: { id: mockOrgId },
      });

      const result = await controller.createOrganization(mockUserId, createDto);

      expect(result.message).toBe('Organization created successfully');
      expect(mockOrganizationsService.createOrganization).toHaveBeenCalledWith(
        mockUserId,
        createDto,
      );
    });
  });

  describe('getMyOrganizations', () => {
    it('should get user organizations', async () => {
      const mockOrgs = {
        message: 'User organizations retrieved successfully',
        organizations: [{ id: mockOrgId, name: 'Test Org' }],
      };

      mockOrganizationsService.getUserOrganizations.mockResolvedValue(mockOrgs);

      const result = await controller.getMyOrganizations(mockUserId);

      expect(result).toEqual(mockOrgs);
      expect(mockOrganizationsService.getUserOrganizations).toHaveBeenCalledWith(mockUserId);
    });
  });

  describe('getAllOrganizations', () => {
    it('should get all organizations with default pagination', async () => {
      const mockResponse = {
        message: 'Organizations retrieved successfully',
        organizations: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      };

      mockOrganizationsService.getAllOrganizations.mockResolvedValue(mockResponse);

      const result = await controller.getAllOrganizations(mockUserId);

      expect(result).toEqual(mockResponse);
      expect(mockOrganizationsService.getAllOrganizations).toHaveBeenCalledWith({
        page: 1,
        limit: 10,
        search: undefined,
      });
    });

    it('should pass pagination and search parameters', async () => {
      mockOrganizationsService.getAllOrganizations.mockResolvedValue({
        message: 'Organizations retrieved successfully',
        organizations: [],
        pagination: { page: 2, limit: 20, total: 0, totalPages: 0 },
      });

      await controller.getAllOrganizations(mockUserId, '2', '20', 'test');

      expect(mockOrganizationsService.getAllOrganizations).toHaveBeenCalledWith({
        page: 2,
        limit: 20,
        search: 'test',
      });
    });
  });

  describe('getOrganization', () => {
    it('should get organization by id', async () => {
      const mockOrg = {
        message: 'Organization retrieved successfully',
        organization: { id: mockOrgId, name: 'Test Org' },
      };

      mockOrganizationsService.getOrganization.mockResolvedValue(mockOrg);

      const result = await controller.getOrganization(mockUserId, mockOrgId);

      expect(result).toEqual(mockOrg);
      expect(mockOrganizationsService.getOrganization).toHaveBeenCalledWith(mockUserId, mockOrgId);
    });
  });

  describe('updateOrganization', () => {
    it('should update organization', async () => {
      const updateDto: UpdateOrganizationDto = {
        name: 'Updated Org',
      };

      mockOrganizationsService.updateOrganization.mockResolvedValue({
        message: 'Organization updated successfully',
        organization: { id: mockOrgId, name: 'Updated Org' },
      });

      const result = await controller.updateOrganization(mockUserId, mockOrgId, updateDto);

      expect(result.message).toBe('Organization updated successfully');
      expect(mockOrganizationsService.updateOrganization).toHaveBeenCalledWith(
        mockUserId,
        mockOrgId,
        updateDto,
      );
    });
  });

  describe('deleteOrganization', () => {
    it('should delete organization', async () => {
      mockOrganizationsService.deleteOrganization.mockResolvedValue({
        message: 'Organization deleted successfully',
      });

      const result = await controller.deleteOrganization(mockUserId, mockOrgId);

      expect(result.message).toBe('Organization deleted successfully');
      expect(mockOrganizationsService.deleteOrganization).toHaveBeenCalledWith(
        mockUserId,
        mockOrgId,
      );
    });
  });

  describe('inviteMember', () => {
    it('should invite member to organization', async () => {
      const inviteDto: InviteMemberDto = {
        email: 'invite@example.com',
        role: OrganizationRole.MEMBER,
      };

      mockOrganizationsService.inviteMember.mockResolvedValue({
        message: 'Invitation sent successfully',
        invitation: { id: 'inv-123', token: 'token-123' },
      });

      const result = await controller.inviteMember(mockUserId, mockOrgId, inviteDto);

      expect(result.message).toBe('Invitation sent successfully');
      expect(mockOrganizationsService.inviteMember).toHaveBeenCalledWith(
        mockUserId,
        mockOrgId,
        inviteDto,
      );
    });
  });

  describe('acceptInvitation', () => {
    it('should accept invitation', async () => {
      const acceptDto: AcceptInvitationDto = {
        token: 'valid-token',
      };

      mockOrganizationsService.acceptInvitation.mockResolvedValue({
        message: 'Successfully joined organization',
        organizationId: mockOrgId,
      });

      const result = await controller.acceptInvitation(mockUserId, acceptDto);

      expect(result.message).toBe('Successfully joined organization');
      expect(mockOrganizationsService.acceptInvitation).toHaveBeenCalledWith(
        mockUserId,
        acceptDto.token,
      );
    });
  });

  describe('removeMember', () => {
    it('should remove member from organization', async () => {
      mockOrganizationsService.removeMember.mockResolvedValue({
        message: 'Member removed successfully',
      });

      const result = await controller.removeMember(mockUserId, mockOrgId, mockMemberId);

      expect(result.message).toBe('Member removed successfully');
      expect(mockOrganizationsService.removeMember).toHaveBeenCalledWith(
        mockUserId,
        mockOrgId,
        mockMemberId,
      );
    });
  });

  describe('updateMemberRole', () => {
    it('should update member role', async () => {
      const updateDto: UpdateMemberRoleDto = {
        role: OrganizationRole.ADMIN,
      };

      const mockMember = {
        organizationId: mockOrgId,
        userId: mockMemberId,
        role: OrganizationRole.ADMIN,
      };

      mockOrganizationsService.updateMemberRole.mockResolvedValue({
        message: 'Member role updated successfully',
        member: mockMember,
      });

      const result = await controller.updateMemberRole(
        mockUserId,
        mockOrgId,
        mockMemberId,
        updateDto,
      );

      expect(result.message).toBe('Member role updated successfully');
      expect(mockOrganizationsService.updateMemberRole).toHaveBeenCalledWith(
        mockUserId,
        mockOrgId,
        mockMemberId,
        updateDto.role,
      );
    });
  });
});
