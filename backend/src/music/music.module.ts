import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MusicController } from './music.controller';
import { MusicService } from './music.service';

import { Music } from '../entities/music.entity';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RecommendedPlaylist } from '../entities/recommended-playlist.entity';
import { RecommendedPlaylistTrack } from '../entities/recommended-playlist-track.entity';
import { MusicPlaybackEvent } from '../entities/music-playback-event.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Music,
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
