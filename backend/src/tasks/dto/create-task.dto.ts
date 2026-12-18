import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsEmail,
  IsInt,
  MaxLength,
  IsDateString,
  Min,
  IsArray,
  ArrayUnique,
} from 'class-validator';

import { TaskPriority } from '../../entities/task.entity';

export class CreateTaskDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  @ApiProperty({
    description: 'Judul tugas.',
    example: 'Menyelesaikan laporan',
    maxLength: 150,
  })
  title: string;

  @IsString()
  @IsOptional()
  @ApiPropertyOptional({
    description: 'Deskripsi tugas.',
    example: 'Menyusun dan memeriksa laporan mingguan.',
  })
  description?: string;

  @IsEmail()
  @IsOptional()
  @MaxLength(150)
  @ApiPropertyOptional({
    description: 'Email atasan untuk notifikasi saat tugas selesai.',
    example: 'atasan@example.com',
    format: 'email',
    maxLength: 150,
    nullable: true,
  })
  supervisorEmail?: string | null;

  @IsDateString()
  @IsOptional()
  @ApiPropertyOptional({
    description: 'Batas waktu dalam format tanggal ISO 8601.',
    example: '2026-12-31T17:00:00.000Z',
    format: 'date-time',
  })
  deadline?: string;

  @IsEnum(TaskPriority)
  @IsOptional()
  @ApiPropertyOptional({
    description: 'Prioritas tugas. Default mengikuti entity: Medium.',
    enum: ['Low', 'Medium', 'High'],
    example: 'High',
  })
  priority?: TaskPriority;

  @IsInt()
  @Min(1)
  @IsOptional()
  @ApiPropertyOptional({
    description:
      'ID anggota yang ditugaskan; hanya dapat dipakai oleh Supervisor.',
    type: Number,
    minimum: 1,
    example: 12,
  })
  assigneeId?: number;

  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @IsOptional()
  @ApiPropertyOptional({
    description:
      'Daftar ID Supervisor penerima notifikasi; unik dan hanya dapat dipakai oleh Member.',
    type: Number,
    isArray: true,
    uniqueItems: true,
    minimum: 1,
    example: [3, 8],
  })
  supervisorIds?: number[];
}
