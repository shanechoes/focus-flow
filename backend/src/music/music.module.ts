import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MusicController } from './music.controller';
import { MusicService } from './music.service';

import { Music } from '../entities/music.entity';
import { UserRecentMusic } from '../entities/user-recent-music.entity';
import { UserFavoriteMusic } from '../entities/user-favorite-music.entity';
import { YouTubeSearchCache } from '../entities/youtube-search-cache.entity';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RecommendedPlaylist } from '../entities/recommended-playlist.entity';
import { RecommendedPlaylistTrack } from '../entities/recommended-playlist-track.entity';
import { MusicPlaybackEvent } from '../entities/music-playback-event.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Music,
      UserRecentMusic,
      UserFavoriteMusic,
      YouTubeSearchCache,
      RecommendedPlaylist,
      RecommendedPlaylistTrack,
      MusicPlaybackEvent,
    ]),
    AuthModule,
  ],
  controllers: [MusicController],
  providers: [MusicService, RolesGuard],
})
export class MusicModule {}
