import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { OrganizationRole } from './invite-member.dto';

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: OrganizationRole, example: OrganizationRole.MEMBER })
  @IsString()
  @IsNotEmpty({ message: 'Role is required' })
  @IsEnum(OrganizationRole, { message: 'Role must be a valid organization role' })
  role: OrganizationRole;
}
