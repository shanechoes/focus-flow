import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

import { TimerPreset } from '../../entities/user-setting.entity';

export class UpdatePomodoroSettingsDto {
  @IsOptional()
  @IsEnum(TimerPreset)
  @ApiPropertyOptional({
    description: 'Preset timer.',
    enum: ['Pomodoro', 'Reading', 'Sprint', 'Custom'],
    example: 'Pomodoro',
  })
  timerPreset?: TimerPreset;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(180)
  @ApiPropertyOptional({
    description: 'Durasi fokus dalam menit (1�180).',
    type: Number,
    minimum: 1,
    maximum: 180,
    example: 25,
  })
  focusDuration?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  @ApiPropertyOptional({
    description: 'Durasi istirahat pendek dalam menit (1�60).',
    type: Number,
    minimum: 1,
    maximum: 60,
    example: 5,
  })
  shortBreakDuration?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  @ApiPropertyOptional({
    description: 'Durasi istirahat panjang dalam menit (1�120).',
    type: Number,
    minimum: 1,
    maximum: 120,
    example: 15,
  })
  longBreakDuration?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  @ApiPropertyOptional({
    description: 'Jumlah sesi fokus sebelum istirahat panjang (1�10).',
    type: Number,
    minimum: 1,
    maximum: 10,
    example: 4,
  })
  sessionsBeforeLongBreak?: number;
}
