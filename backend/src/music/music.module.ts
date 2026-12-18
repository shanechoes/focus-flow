import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MusicController } from './music.controller';
import { MusicService } from './music.service';

import { Music } from '../entities/music.entity';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Music]),
    AuthModule,
  ],
  controllers: [MusicController],
  providers: [MusicService],
})
export class MusicModule {}
