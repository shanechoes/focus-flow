import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { TaskPriority, TaskStatus } from '../../entities/task.entity';

export class GuestTaskDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  @ApiProperty({
    description: 'Judul tugas.',
    example: 'Membaca materi',
    maxLength: 150,
  })
  title: string;

  @IsString()
  @IsOptional()
  @ApiPropertyOptional({
    description: 'Deskripsi tugas.',
    example: 'Membaca bab pertama.',
    nullable: true,
  })
  description?: string | null;

  @IsDateString()
  @IsOptional()
  @ApiPropertyOptional({
    description: 'Batas waktu dalam format tanggal ISO 8601.',
    example: '2026-12-31T17:00:00.000Z',
    format: 'date-time',
    nullable: true,
  })
  deadline?: string | null;

  @IsEnum(TaskPriority)
  @IsOptional()
  @ApiPropertyOptional({
    description: 'Prioritas tugas. Default: Medium.',
    enum: ['Low', 'Medium', 'High'],
    example: 'Medium',
  })
  priority?: TaskPriority;

  @IsEnum(TaskStatus)
  @IsOptional()
  @ApiPropertyOptional({
    description: 'Status tugas. Default: Pending.',
    enum: ['Pending', 'In Progress', 'Completed'],
    example: 'Pending',
  })
  status?: TaskStatus;
}
