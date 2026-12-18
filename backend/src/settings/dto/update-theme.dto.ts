import { IsEnum } from 'class-validator';
import { Theme } from '../../entities/user-setting.entity';

export class UpdateThemeDto {
  @IsEnum(Theme)
  theme: Theme;
}
