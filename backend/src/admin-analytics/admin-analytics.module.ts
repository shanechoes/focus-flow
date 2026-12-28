import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AdminAnalyticsController } from './admin-analytics.controller';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AuthModule } from '../auth/auth.module';
import { MusicPlaybackEvent } from '../entities/music-playback-event.entity';
import { Task } from '../entities/task.entity';
import { User } from '../entities/user.entity';
import { RolesGuard } from '../auth/guards/roles.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Task, MusicPlaybackEvent]),
    AuthModule,
  ],
  controllers: [AdminAnalyticsController],
  providers: [AdminAnalyticsService, RolesGuard],
})
export class AdminAnalyticsModule {}
