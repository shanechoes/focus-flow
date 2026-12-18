import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export class StatisticsQueryDto {
  @IsOptional()
  @IsIn(['daily', 'weekly', 'monthly'])
  @ApiPropertyOptional({
    description: 'Rentang statistik. Default: daily.',
    enum: ['daily', 'weekly', 'monthly'],
    example: 'weekly',
    default: 'daily',
  })
  period?: 'daily' | 'weekly' | 'monthly' = 'daily';
}
