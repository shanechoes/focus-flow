import {
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

import { TimerPreset } from '../../entities/user-setting.entity';

export class UpdatePomodoroSettingsDto {
  @IsOptional()
  @IsEnum(TimerPreset)
  timerPreset?: TimerPreset;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(180)
  focusDuration?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  shortBreakDuration?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  longBreakDuration?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  sessionsBeforeLongBreak?: number;
}