import {
  IsEnum,
  IsInt,
  IsOptional,
  Min,
} from 'class-validator';

import { Type } from 'class-transformer';
import { SessionType } from '../../entities/pomodoro-session.entity';

export class StartSessionDto {
  @IsEnum(SessionType)
  sessionType: SessionType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  taskId?: number;
}