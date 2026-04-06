import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class AcceptInvitationDto {
  @ApiProperty({ example: 'invitation-token-123' })
  @IsString()
  @IsNotEmpty({ message: 'Invitation token is required' })
  token: string;
}
