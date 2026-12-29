import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MusicController } from './music.controller';
import { MusicService } from './music.service';

import { Music } from '../entities/music.entity';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Music]),
    AuthModule,
    StorageModule,
  ],
  controllers: [MusicController],
  providers: [MusicService],
})
export class MusicModule {}
