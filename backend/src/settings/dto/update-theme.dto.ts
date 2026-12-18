import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { Theme } from '../../entities/user-setting.entity';

export class UpdateThemeDto {
  @IsEnum(Theme)
  @ApiProperty({
    description: 'Tema tampilan akun.',
    enum: ['Light', 'Dark'],
    example: 'Dark',
  })
  theme: Theme;
}
