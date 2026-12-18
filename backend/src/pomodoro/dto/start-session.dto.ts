import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { Type } from 'class-transformer';
import { SessionType } from '../../entities/pomodoro-session.entity';

export class StartSessionDto {
  @IsEnum(SessionType)
  @ApiProperty({
    description: 'Jenis sesi yang dimulai.',
    enum: ['Focus', 'Short Break', 'Long Break'],
    example: 'Focus',
  })
  sessionType: SessionType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @ApiPropertyOptional({
    description: 'ID tugas yang ditautkan; hanya valid untuk sesi Focus.',
    type: Number,
    minimum: 1,
    example: 24,
  })
  taskId?: number;
}
