import {
  IsDateString,
  IsEnum,
  IsOptional,
} from 'class-validator';

import { SessionType } from '../../entities/pomodoro-session.entity';

export class GetSessionsQueryDto {
  @IsOptional()
  @IsEnum(SessionType)
  sessionType?: SessionType;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}