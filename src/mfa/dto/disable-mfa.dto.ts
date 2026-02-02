import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class DisableMfaDto {
  @ApiProperty({ example: 'yourPassword123!' })
  @IsString()
  @IsNotEmpty()
  password: string;

  @ApiProperty({ example: '123456', required: false, description: 'Required if TOTP is enabled' })
  @IsString()
  @IsOptional()
  mfaCode?: string;
}

