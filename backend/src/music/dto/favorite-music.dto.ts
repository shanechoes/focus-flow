import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';

export class FavoriteMusicDto {
  @IsIn(['youtube', 'my_music'])
  musicType: 'youtube' | 'my_music';

  @ValidateIf((value: FavoriteMusicDto) => value.musicType === 'youtube')
  @IsString()
  @MaxLength(32)
  videoId?: string;

  @ValidateIf((value: FavoriteMusicDto) => value.musicType === 'my_music')
  @IsInt()
  @Min(1)
  musicId?: number;

  @IsString()
  @MaxLength(255)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  channelName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  thumbnailUrl?: string | null;
}
