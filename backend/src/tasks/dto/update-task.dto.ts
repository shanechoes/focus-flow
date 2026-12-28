import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PartialType } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

import { CreateTaskDto } from './create-task.dto';

export class UpdateTaskDto extends PartialType(CreateTaskDto) {
  @IsInt()
  @Min(1)
  @IsOptional()
  @ApiPropertyOptional({
    description: 'ID anggota pengganti; hanya dapat diubah oleh Supervisor.',
    type: Number,
    minimum: 1,
    example: 12,
  })
  assigneeId?: number;
}
