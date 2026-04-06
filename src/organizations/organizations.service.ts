import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { OrganizationRepository } from '../repositories/organization.repository';
import { UserRepository } from '../repositories/user.repository';
import { v4 as uuidv4 } from 'uuid';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { MailService } from '../mail/mail.service';
import { ActivityLoggerService } from '../activity-logger/activity-logger.service';

@Injectable()
export class OrganizationsService {
  constructor(
    private organizationRepository: OrganizationRepository,
    private userRepository: UserRepository,
    private mailService: MailService,
    private activityLogger: ActivityLoggerService,
  ) {}

  private async logOrganizationEvent(
    userId: string,
    eventType: string,
    orgId: string,
    additionalData: Record<string, any> = {},
  ) {
    try {
      const user = await this.userRepository.findById(userId);
      await this.activityLogger.logAuthEvent({
        userId,
        username: user?.email || userId,
        eventType: eventType as any,
        status: 'success',
        metadata: {
          orgId,
          ...additionalData,
        },
      });
    } catch (error) {
      console.error('Failed to log organization event:', error);
    }
  }

  async createOrganization(userId: string, createOrganizationDto: CreateOrganizationDto) {
    const existingOrg = await this.organizationRepository.findBySlug(createOrganizationDto.slug);
    if (existingOrg) {
      throw new BadRequestException({
        errors: { slug: 'Organization slug is already taken' },
      });
    }

    const organization = await this.organizationRepository.create({
      id: uuidv4(),
      ...createOrganizationDto,
      createdBy: userId,
    });

    await this.organizationRepository.addMember(organization.id, userId, 'owner');

    await this.logOrganizationEvent(userId, 'ORGANIZATION_CREATED', organization.id, {
      name: organization.name,
    });

    const orgWithMembers = await this.organizationRepository.getOrganizationWithMembers(
      organization.id,
    );

    return {
      message: 'Organization created successfully',
      organization: orgWithMembers,
    };
  }

  async getOrganization(userId: string, orgId: string) {
    const isMember = await this.organizationRepository.isMember(orgId, userId);
    if (!isMember) {
      throw new ForbiddenException('You do not have access to this organization');
    }

    const organization = await this.organizationRepository.getOrganizationWithMembers(orgId);
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    return {
      organization,
      message: 'Organization retrieved successfully',
    };
  }

  async updateOrganization(
    userId: string,
    orgId: string,
    updateOrganizationDto: UpdateOrganizationDto,
  ) {
    const userRole = await this.organizationRepository.getUserOrganizationRole(orgId, userId);
    if (!userRole || !['owner', 'admin'].includes(userRole)) {
      throw new ForbiddenException(
        'Only organization owners and admins can update organization details',
      );
    }

    if (updateOrganizationDto.slug) {
      const existingOrg = await this.organizationRepository.findBySlug(updateOrganizationDto.slug);
      if (existingOrg && existingOrg.id !== orgId) {
        throw new BadRequestException({
          errors: { slug: 'Organization slug is already taken' },
        });
      }
    }

    const organization = await this.organizationRepository.update(orgId, updateOrganizationDto);

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    await this.logOrganizationEvent(userId, 'ORGANIZATION_UPDATED', orgId, updateOrganizationDto);

    return {
      message: 'Organization updated successfully',
      organization,
    };
  }

  async deleteOrganization(userId: string, orgId: string) {
    const userRole = await this.organizationRepository.getUserOrganizationRole(orgId, userId);
    if (userRole !== 'owner') {
      throw new ForbiddenException('Only organization owner can delete the organization');
    }

    const organization = await this.organizationRepository.findById(orgId);
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    await this.organizationRepository.delete(orgId);

    await this.logOrganizationEvent(userId, 'ORGANIZATION_DELETED', orgId, {
      name: organization.name,
    });

    return { message: 'Organization deleted successfully' };
  }

  async inviteMember(userId: string, orgId: string, inviteMemberDto: InviteMemberDto) {
    const userRole = await this.organizationRepository.getUserOrganizationRole(orgId, userId);
    if (!userRole || !['owner', 'admin'].includes(userRole)) {
      throw new ForbiddenException('Only organization owners and admins can invite members');
    }

    const organization = await this.organizationRepository.findById(orgId);
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const user = await this.userRepository.findByEmail(inviteMemberDto.email);
    if (user) {
      const existingMember = await this.organizationRepository.isMember(orgId, user.id);
      if (existingMember) {
        throw new BadRequestException({
          errors: { email: 'User is already a member of this organization' },
        });
      }
    }

    const pendingInvitation = await this.organizationRepository.findInvitationByEmail(
      orgId,
      inviteMemberDto.email,
    );
    if (pendingInvitation && !pendingInvitation.used) {
      throw new BadRequestException({
        errors: { email: 'User already has a pending invitation' },
      });
    }

    const invitation = await this.organizationRepository.createInvitation({
      id: uuidv4(),
      organizationId: orgId,
      email: inviteMemberDto.email,
      token: uuidv4(),
      role: inviteMemberDto.role,
      invitedBy: userId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    try {
      await this.mailService.sendOrganizationInvitationEmail({
        to: inviteMemberDto.email,
        organizationName: organization.name,
        organizationSlug: organization.slug,
        invitationToken: invitation.token,
      });
    } catch (error) {
      console.error('Failed to send invitation email:', error);
    }

    await this.logOrganizationEvent(userId, 'ORGANIZATION_MEMBER_INVITED', orgId, {
      email: inviteMemberDto.email,
      role: inviteMemberDto.role,
    });

    return {
      message: 'Invitation sent successfully',
      invitation,
    };
  }

  async acceptInvitation(userId: string, token: string) {
    const invitation = await this.organizationRepository.findInvitationByToken(token);

    if (!invitation) {
      throw new NotFoundException('Invalid invitation token');
    }

    if (invitation.used) {
      throw new BadRequestException('This invitation has already been used');
    }

    if (invitation.expiresAt < new Date()) {
      throw new BadRequestException('This invitation has expired');
    }

    const user = await this.userRepository.findById(userId);
    if (!user || user.email !== invitation.email) {
      throw new ForbiddenException('This invitation was not sent to your email address');
    }

    await this.organizationRepository.addMember(invitation.organizationId, userId, invitation.role);

    await this.organizationRepository.updateInvitationStatus(token, true);

    await this.logOrganizationEvent(
      userId,
      'ORGANIZATION_MEMBER_JOINED',
      invitation.organizationId,
      {
        role: invitation.role,
      },
    );

    return {
      message: 'Successfully joined organization',
      organizationId: invitation.organizationId,
    };
  }

  async removeMember(userId: string, orgId: string, memberId: string) {
    const userRole = await this.organizationRepository.getUserOrganizationRole(orgId, userId);
    const targetRole = await this.organizationRepository.getUserOrganizationRole(orgId, memberId);

    if (userRole !== 'owner') {
      throw new ForbiddenException('Only organization owners can remove members');
    }

    if (targetRole === 'owner') {
      const ownerCount = await this.organizationRepository.getOwnerCount(orgId);
      if (ownerCount <= 1) {
        throw new BadRequestException('Cannot remove the last owner of the organization');
      }
    }

    await this.organizationRepository.removeMember(orgId, memberId);

    await this.logOrganizationEvent(userId, 'ORGANIZATION_MEMBER_REMOVED', orgId, {
      removedUserId: memberId,
    });

    return { message: 'Member removed successfully' };
  }

  async updateMemberRole(userId: string, orgId: string, memberId: string, role: string) {
    const userRole = await this.organizationRepository.getUserOrganizationRole(orgId, userId);
    if (userRole !== 'owner') {
      throw new ForbiddenException('Only organization owners can update member roles');
    }

    const currentRole = await this.organizationRepository.getUserOrganizationRole(orgId, memberId);

    if (currentRole === 'owner' && role !== 'owner') {
      const ownerCount = await this.organizationRepository.getOwnerCount(orgId);
      if (ownerCount <= 1) {
        throw new BadRequestException('Cannot change the role of the last owner');
      }
    }

    const member = await this.organizationRepository.updateMemberRole(orgId, memberId, role);

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    await this.logOrganizationEvent(userId, 'ORGANIZATION_MEMBER_ROLE_UPDATED', orgId, {
      updatedUserId: memberId,
      newRole: role,
    });

    return {
      message: 'Member role updated successfully',
      member,
    };
  }

  async getUserOrganizations(userId: string) {
    const organizations = await this.organizationRepository.getUserOrganizations(userId);

    return {
      organizations,
      message: 'User organizations retrieved successfully',
    };
  }

  async getAllOrganizations(options: { page: number; limit: number; search?: string }) {
    const result = await this.organizationRepository.search(options);

    return {
      organizations: result.organizations,
      pagination: {
        page: options.page,
        limit: options.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / options.limit),
      },
      message: 'Organizations retrieved successfully',
    };
  }
}
