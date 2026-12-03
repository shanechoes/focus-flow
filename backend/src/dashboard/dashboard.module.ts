import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

import { Task } from '../entities/task.entity';
import { PomodoroSession } from '../entities/pomodoro-session.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Task, PomodoroSession]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
