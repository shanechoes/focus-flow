import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  MaxLength,
  ArrayMaxSize,
  IsArray,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { GuestTaskDto } from './guest-task.dto';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @ApiProperty({
    description: 'Nama pengguna.',
    example: 'Sari Putri',
    maxLength: 100,
  })
  name: string;

  @IsEmail()
  @IsNotEmpty()
  @MaxLength(150)
  @ApiProperty({
    description: 'Alamat email unik pengguna.',
    example: 'sari@example.com',
    format: 'email',
    maxLength: 150,
  })
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @ApiProperty({
    description: 'Password minimal 8 karakter.',
    example: 'FocusFlow123',
    minLength: 8,
    maxLength: 72,
  })
  password: string;

  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => GuestTaskDto)
  @IsOptional()
  @ApiPropertyOptional({
    description: 'Hingga 5 tugas demo yang akan disalin ke akun baru.',
    type: () => GuestTaskDto,
    isArray: true,
    maxItems: 5,
  })
  guestTasks?: GuestTaskDto[];
}
