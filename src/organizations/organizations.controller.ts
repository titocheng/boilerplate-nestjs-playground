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
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ThrottlerGuard } from '@nestjs/throttler';

@ApiTags('Organizations')
@ApiBearerAuth()
@Controller('organizations')
@UseGuards(ThrottlerGuard)
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Create new organization' })
  @ApiResponse({ status: 201, description: 'Organization created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request - validation error or slug taken' })
  async createOrganization(
    @CurrentUser('id') userId: string,
    @Body() createOrganizationDto: CreateOrganizationDto,
  ) {
    return this.organizationsService.createOrganization(userId, createOrganizationDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get current user organizations' })
  @ApiResponse({ status: 200, description: 'User organizations retrieved' })
  async getMyOrganizations(@CurrentUser('id') userId: string) {
    return this.organizationsService.getUserOrganizations(userId);
  }

  @Get('all')
  @UseGuards(JwtAuthGuard)
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiOperation({ summary: 'Get all organizations with pagination and search' })
  @ApiResponse({ status: 200, description: 'Organizations retrieved successfully' })
  async getAllOrganizations(
    @CurrentUser('id') userId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.organizationsService.getAllOrganizations({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
      search,
    });
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get organization by ID' })
  @ApiResponse({ status: 200, description: 'Organization retrieved' })
  @ApiResponse({ status: 403, description: 'Forbidden - not a member' })
  @ApiResponse({ status: 404, description: 'Organization not found' })
  async getOrganization(@CurrentUser('id') userId: string, @Param('id') orgId: string) {
    return this.organizationsService.getOrganization(userId, orgId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Update organization' })
  @ApiResponse({ status: 200, description: 'Organization updated' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Organization not found' })
  async updateOrganization(
    @CurrentUser('id') userId: string,
    @Param('id') orgId: string,
    @Body() updateOrganizationDto: UpdateOrganizationDto,
  ) {
    return this.organizationsService.updateOrganization(userId, orgId, updateOrganizationDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Delete organization' })
  @ApiResponse({ status: 200, description: 'Organization deleted' })
  @ApiResponse({ status: 403, description: 'Forbidden - not the owner' })
  @ApiResponse({ status: 404, description: 'Organization not found' })
  async deleteOrganization(@CurrentUser('id') userId: string, @Param('id') orgId: string) {
    return this.organizationsService.deleteOrganization(userId, orgId);
  }

  @Post(':id/members/invite')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Invite member to organization' })
  @ApiResponse({ status: 201, description: 'Invitation sent successfully' })
  @ApiResponse({ status: 400, description: 'Bad request - already member or pending invite' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Organization not found' })
  async inviteMember(
    @CurrentUser('id') userId: string,
    @Param('id') orgId: string,
    @Body() inviteMemberDto: InviteMemberDto,
  ) {
    return this.organizationsService.inviteMember(userId, orgId, inviteMemberDto);
  }

  @Post('members/accept-invitation')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Accept organization invitation' })
  @ApiResponse({ status: 200, description: 'Invitation accepted successfully' })
  @ApiResponse({ status: 400, description: 'Bad request - invalid or expired token' })
  @ApiResponse({ status: 403, description: 'Forbidden - invitation not for this user' })
  @ApiResponse({ status: 404, description: 'Invitation not found' })
  async acceptInvitation(
    @CurrentUser('id') userId: string,
    @Body() acceptInvitationDto: AcceptInvitationDto,
  ) {
    return this.organizationsService.acceptInvitation(userId, acceptInvitationDto.token);
  }

  @Delete(':id/members/:memberId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Remove member from organization' })
  @ApiResponse({ status: 200, description: 'Member removed successfully' })
  @ApiResponse({ status: 400, description: 'Bad request - cannot remove last owner' })
  @ApiResponse({ status: 403, description: 'Forbidden - not the owner' })
  @ApiResponse({ status: 404, description: 'Organization or member not found' })
  async removeMember(
    @CurrentUser('id') userId: string,
    @Param('id') orgId: string,
    @Param('memberId') memberId: string,
  ) {
    return this.organizationsService.removeMember(userId, orgId, memberId);
  }

  @Patch(':id/members/:memberId/role')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Update member role' })
  @ApiResponse({ status: 200, description: 'Member role updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad request - cannot change last owner' })
  @ApiResponse({ status: 403, description: 'Forbidden - not the owner' })
  @ApiResponse({ status: 404, description: 'Organization or member not found' })
  async updateMemberRole(
    @CurrentUser('id') userId: string,
    @Param('id') orgId: string,
    @Param('memberId') memberId: string,
    @Body() updateMemberRoleDto: UpdateMemberRoleDto,
  ) {
    return this.organizationsService.updateMemberRole(
      userId,
      orgId,
      memberId,
      updateMemberRoleDto.role,
    );
  }
}
