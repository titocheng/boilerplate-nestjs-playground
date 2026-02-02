import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';

export class GenerateBackupCodesDto {
  @ApiProperty({ example: 'yourPassword123!' })
  @IsString()
  @IsNotEmpty()
  password: string;
}

