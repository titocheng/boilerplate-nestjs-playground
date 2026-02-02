import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsEnum } from 'class-validator';

export enum MfaVerificationMethod {
  TOTP = 'TOTP',
  BACKUP = 'BACKUP',
}

export class VerifyMfaDto {
  @ApiProperty({ 
    example: 'mfa-token-uuid',
    description: 'The MFA token received from the login response'
  })
  @IsString()
  @IsNotEmpty()
  mfaToken: string;

  @ApiProperty({ 
    example: '123456',
    description: 'The 6-digit code from your authenticator app or an 8-character backup code'
  })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ 
    enum: MfaVerificationMethod, 
    example: MfaVerificationMethod.TOTP,
    description: 'The verification method: TOTP (authenticator app) or BACKUP (recovery code)'
  })
  @IsEnum(MfaVerificationMethod)
  @IsNotEmpty()
  method: MfaVerificationMethod;
}
