import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional } from 'class-validator';

import { SessionType } from '../../entities/pomodoro-session.entity';

export class GetSessionsQueryDto {
  @IsOptional()
  @IsEnum(SessionType)
  @ApiPropertyOptional({
    description: 'Filter jenis sesi.',
    enum: ['Focus', 'Short Break', 'Long Break'],
    example: 'Focus',
  })
  sessionType?: SessionType;

  @IsOptional()
  @IsDateString()
  @ApiPropertyOptional({
    description: 'Tanggal awal filter (YYYY-MM-DD).',
    example: '2026-12-01',
    format: 'date',
  })
  from?: string;

  @IsOptional()
  @IsDateString()
  @ApiPropertyOptional({
    description: 'Tanggal akhir filter (YYYY-MM-DD), inklusif.',
    example: '2026-12-31',
    format: 'date',
  })
  to?: string;
}
