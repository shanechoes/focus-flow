import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class PlaylistTrackDto {
  @IsString()
  @MaxLength(20)
  videoId: string;

  @IsString()
  @MaxLength(255)
  title: string;

  @IsString()
  @MaxLength(255)
  channelTitle: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  thumbnail?: string;
}

export class ManagePlaylistDto {
  @IsString()
  @MaxLength(150)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PlaylistTrackDto)
  tracks: PlaylistTrackDto[];
}
