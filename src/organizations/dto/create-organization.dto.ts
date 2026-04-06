import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsUrl, Matches, MaxLength } from 'class-validator';

export class CreateOrganizationDto {
  @ApiProperty({ example: 'My Organization' })
  @IsString()
  @IsNotEmpty({ message: 'Organization name is required' })
  @MaxLength(255, { message: 'Name must be less than 255 characters' })
  name: string;

  @ApiProperty({ example: 'my-org' })
  @IsString()
  @IsNotEmpty({ message: 'Slug is required' })
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug must be lowercase alphanumeric with hyphens only',
  })
  @MaxLength(255, { message: 'Slug must be less than 255 characters' })
  slug: string;

  @ApiProperty({ example: 'This is my organization', required: false })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ example: 'https://example.com/logo.png', required: false })
  @IsUrl({}, { message: 'Logo URL must be a valid URL' })
  @IsOptional()
  logoUrl?: string;

  @ApiProperty({ example: 'https://example.com', required: false })
  @IsUrl({}, { message: 'Website must be a valid URL' })
  @IsOptional()
  website?: string;
}
