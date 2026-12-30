import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { TaskNotificationService } from './task-notification.service';

import { Task } from '../entities/task.entity';
import { PomodoroSession } from '../entities/pomodoro-session.entity';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Task, PomodoroSession]),
    AuthModule,
    UsersModule,
  ],
  controllers: [TasksController],
  providers: [TasksService, TaskNotificationService],
  exports: [TasksService],
})
export class TasksModule {}
