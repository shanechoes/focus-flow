import { IsIn, IsOptional } from 'class-validator';

export class StatisticsQueryDto {
  @IsOptional()
  @IsIn(['daily', 'weekly', 'monthly'])
  period?: 'daily' | 'weekly' | 'monthly' = 'daily';
}
