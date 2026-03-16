import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  Matches,
  IsOptional,
  IsBoolean,
} from 'class-validator';
import { Role } from '../../rbac/constants/roles';

export class CreateUserDto {
  @ApiProperty({ example: 'john.doe@example.com' })
  @IsEmail()
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @ApiProperty({ example: 'John' })
  @IsString()
  @IsOptional()
  firstName?: string;

  @ApiProperty({ example: 'Doe' })
  @IsString()
  @IsOptional()
  lastName?: string;

  @ApiProperty({ example: 'TempPassword123!', required: false })
  @IsString()
  @IsOptional()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @Matches(/((?=.*\d)|(?=.*\W+))(?![.\n])(?=.*[A-Z])(?=.*[a-z]).*$/, {
    message: 'Password must contain uppercase, lowercase, and number',
  })
  password?: string;

  @ApiProperty({
    example: ['user'],
    description:
      'Roles to assign (super_admin can assign any role, admin cannot assign admin/super_admin)',
    type: [String],
  })
  @IsOptional()
  roles?: Role[];

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  sendWelcomeEmail?: boolean = true;

  
  @ApiProperty({ example: 'John' })
  @IsString()
  @IsOptional()
  _tambo_statusMessage?: string;

  @ApiProperty({ example: 'John' })
  @IsString()
  @IsOptional()
  _tambo_completionStatusMessage?: string;
}
