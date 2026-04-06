import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { OrganizationsService } from './organizations.service';
import { OrganizationRepository } from '../repositories/organization.repository';
import { UserRepository } from '../repositories/user.repository';
import { MailService } from '../mail/mail.service';
import { ActivityLoggerService } from '../activity-logger/activity-logger.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { InviteMemberDto, OrganizationRole } from './dto/invite-member.dto';

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  let mockOrganizationRepository: any;
  let mockUserRepository: any;
  let mockMailService: any;
  let mockActivityLogger: any;

  const mockUserId = 'user-123';
  const mockOrgId = 'org-123';
  const mockMemberId = 'member-456';

  beforeEach(async () => {
    mockOrganizationRepository = {
      findBySlug: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      addMember: jest.fn(),
      removeMember: jest.fn(),
      updateMemberRole: jest.fn(),
      getUserOrganizationRole: jest.fn(),
      isMember: jest.fn(),
      getUserOrganizations: jest.fn(),
      getOrganizationWithMembers: jest.fn(),
      createInvitation: jest.fn(),
      findInvitationByToken: jest.fn(),
      findInvitationByEmail: jest.fn(),
      updateInvitationStatus: jest.fn(),
      getOwnerCount: jest.fn(),
      search: jest.fn(),
    };

    mockUserRepository = {
      findById: jest.fn(),
      findByEmail: jest.fn(),
    };

    mockMailService = {
      sendOrganizationInvitationEmail: jest.fn(),
    };

    mockActivityLogger = {
      logAuthEvent: jest.fn(),
      logPageVisit: jest.fn(),
      queryAuthLogs: jest.fn(),
      queryPageLogs: jest.fn(),
      getAuthStats: jest.fn(),
      getPageStats: jest.fn(),
      getSuspiciousLogs: jest.fn(),
      deleteOldAuthLogs: jest.fn(),
      deleteOldPageLogs: jest.fn(),
      getUserEngagement: jest.fn(),
      getMostActiveUsers: jest.fn(),
      getUserJourney: jest.fn(),
      getGeographicAnalytics: jest.fn(),
      getSuspiciousLocations: jest.fn(),
      getPeakUsageHours: jest.fn(),
      getWeeklyPatterns: jest.fn(),
      getBruteForceAnalysis: jest.fn(),
      getIpReputation: jest.fn(),
      getDeviceAnalytics: jest.fn(),
      getResponseTimeAnalysis: jest.fn(),
      getErrorRateAnalysis: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        {
          provide: OrganizationRepository,
          useValue: mockOrganizationRepository,
        },
        {
          provide: UserRepository,
          useValue: mockUserRepository,
        },
        {
          provide: MailService,
          useValue: mockMailService,
        },
        {
          provide: ActivityLoggerService,
          useValue: mockActivityLogger,
        },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createOrganization', () => {
    it('should create organization successfully', async () => {
      const createDto: CreateOrganizationDto = {
        name: 'Test Organization',
        slug: 'test-org',
        description: 'Test description',
      };

      const mockOrganization = {
        id: mockOrgId,
        name: createDto.name,
        slug: createDto.slug,
      };

      mockOrganizationRepository.findBySlug.mockResolvedValue(null);
      mockOrganizationRepository.create.mockResolvedValue(mockOrganization);
      mockOrganizationRepository.addMember.mockResolvedValue({});
      mockOrganizationRepository.getOrganizationWithMembers.mockResolvedValue({
        organization: mockOrganization,
        members: [],
      });

      const result = await service.createOrganization(mockUserId, createDto);

      expect(result.message).toBe('Organization created successfully');
      expect(result.organization).toBeDefined();
      expect(mockOrganizationRepository.findBySlug).toHaveBeenCalledWith(createDto.slug);
      expect(mockOrganizationRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          id: expect.any(String),
          ...createDto,
          createdBy: mockUserId,
        }),
      );
      expect(mockOrganizationRepository.addMember).toHaveBeenCalledWith(
        mockOrgId,
        mockUserId,
        'owner',
      );
      expect(mockActivityLogger.logAuthEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'ORGANIZATION_CREATED',
        }),
      );
    });

    it('should throw BadRequestException if slug is taken', async () => {
      const createDto: CreateOrganizationDto = {
        name: 'Test Organization',
        slug: 'test-org',
      };

      mockOrganizationRepository.findBySlug.mockResolvedValue({ id: 'existing-org' });

      await expect(service.createOrganization(mockUserId, createDto)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockOrganizationRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('getOrganization', () => {
    it('should return organization for member', async () => {
      const mockOrganization = {
        id: mockOrgId,
        name: 'Test Org',
      };

      mockOrganizationRepository.isMember.mockResolvedValue(true);
      mockOrganizationRepository.getOrganizationWithMembers.mockResolvedValue({
        organization: mockOrganization,
        members: [],
      });

      const result = await service.getOrganization(mockUserId, mockOrgId);

      expect(result.message).toBe('Organization retrieved successfully');
      expect(result.organization).toBeDefined();
    });

    it('should throw ForbiddenException for non-member', async () => {
      mockOrganizationRepository.isMember.mockResolvedValue(false);

      await expect(service.getOrganization(mockUserId, mockOrgId)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockOrganizationRepository.getOrganizationWithMembers).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if organization not found', async () => {
      mockOrganizationRepository.isMember.mockResolvedValue(true);
      mockOrganizationRepository.getOrganizationWithMembers.mockResolvedValue(null);

      await expect(service.getOrganization(mockUserId, mockOrgId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateOrganization', () => {
    it('should update organization as owner', async () => {
      const updateDto: UpdateOrganizationDto = {
        name: 'Updated Org',
      };

      const mockOrganization = {
        id: mockOrgId,
        name: 'Updated Org',
      };

      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.update.mockResolvedValue(mockOrganization);

      const result = await service.updateOrganization(mockUserId, mockOrgId, updateDto);

      expect(result.message).toBe('Organization updated successfully');
      expect(mockOrganizationRepository.update).toHaveBeenCalledWith(mockOrgId, updateDto);
      expect(mockActivityLogger.logAuthEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'ORGANIZATION_UPDATED',
        }),
      );
    });

    it('should fail if user is not owner or admin', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('member');

      await expect(
        service.updateOrganization(mockUserId, mockOrgId, { name: 'Updated' }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockOrganizationRepository.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if organization not found', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.update.mockResolvedValue(null);

      await expect(
        service.updateOrganization(mockUserId, mockOrgId, { name: 'Updated' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteOrganization', () => {
    it('should delete organization as owner', async () => {
      const mockOrganization = {
        id: mockOrgId,
        name: 'Test Org',
      };

      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.findById.mockResolvedValue(mockOrganization);
      mockOrganizationRepository.delete.mockResolvedValue(undefined);

      const result = await service.deleteOrganization(mockUserId, mockOrgId);

      expect(result.message).toBe('Organization deleted successfully');
      expect(mockOrganizationRepository.delete).toHaveBeenCalledWith(mockOrgId);
      expect(mockActivityLogger.logAuthEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'ORGANIZATION_DELETED',
        }),
      );
    });

    it('should fail if user is not owner', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('admin');

      await expect(service.deleteOrganization(mockUserId, mockOrgId)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockOrganizationRepository.delete).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if organization not found', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.findById.mockResolvedValue(null);

      await expect(service.deleteOrganization(mockUserId, mockOrgId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('inviteMember', () => {
    it('should invite member as owner', async () => {
      const inviteDto: InviteMemberDto = {
        email: 'invite@example.com',
        role: OrganizationRole.MEMBER,
      };

      const mockOrganization = {
        id: mockOrgId,
        name: 'Test Org',
        slug: 'test-org',
      };

      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.findById.mockResolvedValue(mockOrganization);
      mockUserRepository.findByEmail.mockResolvedValue(null);
      mockOrganizationRepository.isMember.mockResolvedValue(false);
      mockOrganizationRepository.findInvitationByEmail.mockResolvedValue(null);
      mockOrganizationRepository.createInvitation.mockResolvedValue({
        id: 'inv-123',
        token: 'token-123',
      });

      const result = await service.inviteMember(mockUserId, mockOrgId, inviteDto);

      expect(result.message).toBe('Invitation sent successfully');
      expect(result.invitation).toBeDefined();
      expect(mockMailService.sendOrganizationInvitationEmail).toHaveBeenCalled();
      expect(mockActivityLogger.logAuthEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'ORGANIZATION_MEMBER_INVITED',
        }),
      );
    });

    it('should fail if user is not owner or admin', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('member');

      await expect(
        service.inviteMember(mockUserId, mockOrgId, {
          email: 'test@example.com',
          role: OrganizationRole.MEMBER,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should fail if user is already a member', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.findById.mockResolvedValue({ id: mockOrgId });
      mockUserRepository.findByEmail.mockResolvedValue({ id: mockMemberId });
      mockOrganizationRepository.isMember.mockResolvedValue(true);

      await expect(
        service.inviteMember(mockUserId, mockOrgId, {
          email: 'test@example.com',
          role: OrganizationRole.MEMBER,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should fail if invitation already pending', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.findById.mockResolvedValue({ id: mockOrgId });
      mockUserRepository.findByEmail.mockResolvedValue(null);
      mockOrganizationRepository.isMember.mockResolvedValue(false);
      mockOrganizationRepository.findInvitationByEmail.mockResolvedValue({
        id: 'inv-123',
        used: false,
      });

      await expect(
        service.inviteMember(mockUserId, mockOrgId, {
          email: 'test@example.com',
          role: OrganizationRole.MEMBER,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('acceptInvitation', () => {
    it('should accept valid invitation', async () => {
      const mockInvitation = {
        id: 'inv-123',
        organizationId: mockOrgId,
        email: 'test@example.com',
        role: 'member',
        used: false,
        expiresAt: new Date(Date.now() + 100000),
      };

      const mockUser = {
        id: mockUserId,
        email: 'test@example.com',
      };

      mockOrganizationRepository.findInvitationByToken.mockResolvedValue(mockInvitation);
      mockUserRepository.findById.mockResolvedValue(mockUser);
      mockOrganizationRepository.addMember.mockResolvedValue({});
      mockOrganizationRepository.updateInvitationStatus.mockResolvedValue({});

      const result = await service.acceptInvitation(mockUserId, 'valid-token');

      expect(result.message).toBe('Successfully joined organization');
      expect(result.organizationId).toBe(mockOrgId);
      expect(mockOrganizationRepository.addMember).toHaveBeenCalledWith(
        mockOrgId,
        mockUserId,
        mockInvitation.role,
      );
      expect(mockActivityLogger.logAuthEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'ORGANIZATION_MEMBER_JOINED',
        }),
      );
    });

    it('should throw NotFoundException for invalid token', async () => {
      mockOrganizationRepository.findInvitationByToken.mockResolvedValue(null);

      await expect(service.acceptInvitation(mockUserId, 'invalid-token')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException for used invitation', async () => {
      mockOrganizationRepository.findInvitationByToken.mockResolvedValue({
        used: true,
        expiresAt: new Date(Date.now() + 100000),
      });

      await expect(service.acceptInvitation(mockUserId, 'used-token')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException for expired invitation', async () => {
      mockOrganizationRepository.findInvitationByToken.mockResolvedValue({
        used: false,
        expiresAt: new Date(Date.now() - 100000),
      });

      await expect(service.acceptInvitation(mockUserId, 'expired-token')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw ForbiddenException for wrong email', async () => {
      const mockUser = {
        id: mockUserId,
        email: 'different@example.com',
      };

      mockOrganizationRepository.findInvitationByToken.mockResolvedValue({
        used: false,
        expiresAt: new Date(Date.now() + 100000),
        email: 'test@example.com',
      });
      mockUserRepository.findById.mockResolvedValue(mockUser);

      await expect(service.acceptInvitation(mockUserId, 'valid-token')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('removeMember', () => {
    it('should remove member as owner', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockImplementationOnce(
        async (orgId: string, userId: string) => {
          if (userId === mockUserId) return 'owner';
          if (userId === mockMemberId) return 'member';
          return null;
        },
      );
      mockOrganizationRepository.removeMember.mockResolvedValue(undefined);

      const result = await service.removeMember(mockUserId, mockOrgId, mockMemberId);

      expect(result.message).toBe('Member removed successfully');
      expect(mockOrganizationRepository.removeMember).toHaveBeenCalledWith(mockOrgId, mockMemberId);
      expect(mockActivityLogger.logAuthEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'ORGANIZATION_MEMBER_REMOVED',
        }),
      );
    });

    it('should fail if user is not owner', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('admin');

      await expect(service.removeMember(mockUserId, mockOrgId, mockMemberId)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should fail removing the last owner', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.getOwnerCount.mockResolvedValue(1);

      await expect(service.removeMember(mockUserId, mockOrgId, mockMemberId)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('updateMemberRole', () => {
    it('should update member role as owner', async () => {
      const mockMember = {
        organizationId: mockOrgId,
        userId: mockMemberId,
        role: 'admin',
      };

      mockOrganizationRepository.getUserOrganizationRole.mockImplementationOnce(
        async (orgId: string, userId: string) => {
          if (userId === mockUserId) return 'owner';
          if (userId === mockMemberId) return 'member';
          return null;
        },
      );
      mockOrganizationRepository.getOwnerCount.mockResolvedValue(2);
      mockOrganizationRepository.updateMemberRole.mockResolvedValue(mockMember);

      const result = await service.updateMemberRole(mockUserId, mockOrgId, mockMemberId, 'admin');

      expect(result.message).toBe('Member role updated successfully');
      expect(mockOrganizationRepository.updateMemberRole).toHaveBeenCalledWith(
        mockOrgId,
        mockMemberId,
        'admin',
      );
    });

    it('should fail if user is not owner', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('admin');

      await expect(
        service.updateMemberRole(mockUserId, mockOrgId, mockMemberId, 'admin'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should fail changing role of last owner', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.getUserOrganizationRole.mockResolvedValue('owner');
      mockOrganizationRepository.getOwnerCount.mockResolvedValue(1);

      await expect(
        service.updateMemberRole(mockUserId, mockOrgId, mockMemberId, 'admin'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if member not found', async () => {
      mockOrganizationRepository.getUserOrganizationRole.mockImplementationOnce(
        async (orgId: string, userId: string) => {
          if (userId === mockUserId) return 'owner';
          if (userId === mockMemberId) return 'member';
          return null;
        },
      );
      mockOrganizationRepository.getOwnerCount.mockResolvedValue(2);
      mockOrganizationRepository.updateMemberRole.mockResolvedValue(null);

      await expect(
        service.updateMemberRole(mockUserId, mockOrgId, mockMemberId, 'admin'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getUserOrganizations', () => {
    it('should return user organizations', async () => {
      const mockOrgs = [
        {
          organizationId: 'org-1',
          name: 'Org 1',
          slug: 'org-1',
          role: 'owner',
        },
      ];

      mockOrganizationRepository.getUserOrganizations.mockResolvedValue(mockOrgs);

      const result = await service.getUserOrganizations(mockUserId);

      expect(result.message).toBe('User organizations retrieved successfully');
      expect(result.organizations).toEqual(mockOrgs);
      expect(mockOrganizationRepository.getUserOrganizations).toHaveBeenCalledWith(mockUserId);
    });
  });

  describe('getAllOrganizations', () => {
    it('should return all organizations with pagination', async () => {
      const mockResult = {
        organizations: [{ id: mockOrgId, name: 'Test Org' }],
        total: 1,
      };

      mockOrganizationRepository.search.mockResolvedValue(mockResult);

      const result = await service.getAllOrganizations({
        page: 1,
        limit: 10,
      });

      expect(result.message).toBe('Organizations retrieved successfully');
      expect(result.organizations).toEqual(mockResult.organizations);
      expect(result.pagination).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
    });

    it('should pass search parameter', async () => {
      mockOrganizationRepository.search.mockResolvedValue({
        organizations: [],
        total: 0,
      });

      await service.getAllOrganizations({
        page: 1,
        limit: 10,
        search: 'test',
      });

      expect(mockOrganizationRepository.search).toHaveBeenCalledWith({
        page: 1,
        limit: 10,
        search: 'test',
      });
    });
  });
});
