import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { PomodoroController } from './pomodoro.controller';
import { PomodoroService } from './pomodoro.service';

import { PomodoroSession } from '../entities/pomodoro-session.entity';
import { UserSetting } from '../entities/user-setting.entity';
import { Task } from '../entities/task.entity';

import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PomodoroSession,
      UserSetting,
      Task,
    ]),
    AuthModule,
  ],
  controllers: [PomodoroController],
  providers: [PomodoroService],
  exports: [PomodoroService],
})
export class PomodoroModule {}