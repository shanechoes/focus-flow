import { IsEnum, IsIn, IsOptional } from 'class-validator';

import {
  TaskPriority,
  TaskStatus,
} from '../../entities/task.entity';

export class GetTasksQueryDto {
  @IsOptional()
  @IsIn(['personal', 'team'])
  scope?: 'personal' | 'team';

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;
}