import { IsOptional, IsDateString, IsInt, Min, Max, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class AnalyticsQueryDto {
  // @ApiProperty({ required: false })
  // @IsOptional()
  // @IsDateString()
  // startDate?: string;

  // @ApiProperty({ required: false })
  // @IsOptional()
  // @IsDateString()
  // endDate?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsEnum(['today', 'week', 'month', 'quarter', 'year'])
  range?: 'today' | 'week' | 'month' | 'quarter' | 'year';

  @ApiProperty({ required: false, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;
}

