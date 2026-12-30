import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { AppController } from './app.controller';
import { AppService } from './app.service';

import { User } from './entities/user.entity';
import { Task } from './entities/task.entity';
import { PomodoroSession } from './entities/pomodoro-session.entity';
import { Music } from './entities/music.entity';
import { UserSetting } from './entities/user-setting.entity';
import { Motivation } from './entities/motivation.entity';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { TasksModule } from './tasks/tasks.module';
import { PomodoroModule } from './pomodoro/pomodoro.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { MusicModule } from './music/music.module';
import { MotivationsModule } from './motivations/motivations.module';
import { SettingsModule } from './settings/settings.module';
import { AdminAnalyticsModule } from './admin-analytics/admin-analytics.module';
  
@Module({
  imports: [
    ScheduleModule.forRoot(),
     // Membaca konfigurasi dari file .env
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    // Mengatur koneksi database MySQL
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],

      useFactory: (configService: ConfigService) => ({
        type: 'mysql' as const,
        host: configService.get<string>('DB_HOST'),
        port: Number(configService.get<string>('DB_PORT') ?? 3306),
        username: configService.get<string>('DB_USERNAME'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_DATABASE'),

        autoLoadEntities: true,
        synchronize: false,
      }),
    }),

    TypeOrmModule.forFeature([
      User,
      Task,
      PomodoroSession,
      Music,
      UserSetting,
      Motivation,
    ]),

    UsersModule,

    AuthModule,

    TasksModule,

    PomodoroModule,

    DashboardModule,

    MusicModule,

    MotivationsModule,

    SettingsModule,

    AdminAnalyticsModule,
  ],

  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
