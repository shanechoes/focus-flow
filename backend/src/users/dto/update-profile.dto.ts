import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class UpdateProfileDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @ApiProperty({
    description: 'Nama profil.',
    example: 'Sari Putri',
    maxLength: 100,
  })
  name: string;

  @IsEmail()
  @IsNotEmpty()
  @MaxLength(150)
  @ApiProperty({
    description: 'Alamat email profil.',
    example: 'sari@example.com',
    format: 'email',
    maxLength: 150,
  })
  email: string;
}
