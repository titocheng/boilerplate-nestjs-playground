import { IsString, IsNotEmpty, IsOptional, IsArray, ArrayMinSize } from 'class-validator';

export class AssignPermissionDto {
  @IsString()
  @IsNotEmpty()
  userId: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  permissionIds: string[];

  @IsString()
  @IsOptional()
  modelType?: string;
}
