import { IsOptional, IsEnum, IsNumber, Min, Max, IsDateString } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class UserAnalyticsQueryDto {
  @ApiProperty({
    description: 'Time range for analytics',
    enum: ['today', 'week', 'month', 'quarter', 'year'],
    required: false,
    example: 'week',
  })
  @IsOptional()
  @IsEnum(['today', 'week', 'month', 'quarter', 'year'])
  range?: string = 'week';

  @ApiProperty({
    description: 'Number of results to return (1-100)',
    required: false,
    example: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 10;

  @ApiProperty({
    description: 'Start date for custom range (ISO format)',
    required: false,
    example: '2024-01-01T00:00:00Z',
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiProperty({
    description: 'End date for custom range (ISO format)',
    required: false,
    example: '2024-01-31T23:59:59Z',
  })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class GeographicQueryDto {
  @ApiProperty({
    description: 'Time range for analytics',
    enum: ['today', 'week', 'month', 'quarter', 'year'],
    required: false,
    example: 'week',
  })
  @IsOptional()
  @IsEnum(['today', 'week', 'month', 'quarter', 'year'])
  range?: string = 'week';

  @ApiProperty({
    description: 'Minimum threshold for suspicious activity',
    required: false,
    example: 5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  threshold?: number = 5;
}

export class SecurityQueryDto {
  @ApiProperty({
    description: 'Time window in minutes for analysis',
    required: false,
    example: 60,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(1440)
  timeWindow?: number = 60;

  @ApiProperty({
    description: 'Time range for analytics',
    enum: ['today', 'week', 'month', 'quarter', 'year'],
    required: false,
    example: 'week',
  })
  @IsOptional()
  @IsEnum(['today', 'week', 'month', 'quarter', 'year'])
  range?: string = 'week';
}

export class PerformanceQueryDto {
  @ApiProperty({
    description: 'Time range for analytics',
    enum: ['today', 'week', 'month', 'quarter', 'year'],
    required: false,
    example: 'week',
  })
  @IsOptional()
  @IsEnum(['today', 'week', 'month', 'quarter', 'year'])
  range?: string = 'week';

  @ApiProperty({
    description: 'Minimum response time threshold in ms',
    required: false,
    example: 1000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minResponseTime?: number;
}

export class ExportQueryDto {
  @ApiProperty({
    description: 'Export format',
    enum: ['csv', 'json'],
    required: false,
    example: 'json',
  })
  @IsOptional()
  @IsEnum(['csv', 'json'])
  format?: string = 'json';

  @ApiProperty({
    description: 'Time range for export',
    enum: ['today', 'week', 'month', 'quarter', 'year'],
    required: false,
    example: 'week',
  })
  @IsOptional()
  @IsEnum(['today', 'week', 'month', 'quarter', 'year'])
  range?: string = 'week';

  @ApiProperty({
    description: 'Start date for custom range (ISO format)',
    required: false,
    example: '2024-01-01T00:00:00Z',
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiProperty({
    description: 'End date for custom range (ISO format)',
    required: false,
    example: '2024-01-31T23:59:59Z',
  })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class SnapshotDto {
  @ApiProperty({
    description: 'Snapshot name',
    required: true,
    example: 'Weekly Security Report',
  })
  name!: string;

  @ApiProperty({
    description: 'Snapshot type',
    enum: ['security', 'performance', 'user-behavior', 'geographic'],
    required: true,
    example: 'security',
  })
  type!: string;

  @ApiProperty({
    description: 'Filters used for the snapshot',
    required: false,
    example: { range: 'week', threshold: 5 },
  })
  @IsOptional()
  filters?: any;
}
