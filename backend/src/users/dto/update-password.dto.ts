import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdatePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  @ApiProperty({
    description: 'Password saat ini.',
    example: 'OldPassword123',
    maxLength: 72,
  })
  currentPassword: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @ApiProperty({
    description: 'Password baru minimal 8 karakter.',
    example: 'NewPassword123',
    minLength: 8,
    maxLength: 72,
  })
  newPassword: string;
}
