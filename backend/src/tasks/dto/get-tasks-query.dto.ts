import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';

import { TaskPriority, TaskStatus } from '../../entities/task.entity';

export class GetTasksQueryDto {
  @IsOptional()
  @IsEnum(TaskStatus)
  @ApiPropertyOptional({
    description: 'Filter status tugas.',
    enum: ['Pending', 'In Progress', 'Completed'],
    example: 'Pending',
  })
  status?: TaskStatus;

  @IsOptional()
  @IsEnum(TaskPriority)
  @ApiPropertyOptional({
    description: 'Filter prioritas tugas.',
    enum: ['Low', 'Medium', 'High'],
    example: 'High',
  })
  priority?: TaskPriority;
}
