import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class RecordPlaybackCompletedDto {
  @IsIn(['youtube', 'local'])
  type: 'youtube' | 'local';

  @ValidateIf((dto: RecordPlaybackCompletedDto) => dto.type === 'youtube')
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{11}$/)
  videoId?: string;

  @ValidateIf((dto: RecordPlaybackCompletedDto) => dto.type === 'local')
  @IsInt()
  @Min(1)
  musicId?: number;

  @IsString()
  @MaxLength(255)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  artist?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  playlistId?: number;
}
