import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(150)
  @ApiProperty({
    description: 'Alamat email akun.',
    example: 'sari@example.com',
    format: 'email',
    maxLength: 150,
  })
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  @ApiProperty({
    description: 'Password akun.',
    example: 'FocusFlow123',
    minLength: 1,
    maxLength: 72,
  })
  password: string;
}
