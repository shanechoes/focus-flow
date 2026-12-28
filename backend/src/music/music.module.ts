import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MusicController } from './music.controller';
import { MusicService } from './music.service';

import { Music } from '../entities/music.entity';
import { UserRecentMusic } from '../entities/user-recent-music.entity';
import { UserFavoriteMusic } from '../entities/user-favorite-music.entity';
import { YouTubeSearchCache } from '../entities/youtube-search-cache.entity';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Music,
      UserRecentMusic,
      UserFavoriteMusic,
      YouTubeSearchCache,
    ]),
    AuthModule,
  ],
  controllers: [MusicController],
  providers: [MusicService],
})
export class MusicModule {}
