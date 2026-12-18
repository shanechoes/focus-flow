import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Task, TaskStatus } from '../entities/task.entity';
import { User } from '../entities/user.entity';
import {
  PomodoroSession,
  SessionStatus,
  SessionType,
} from '../entities/pomodoro-session.entity';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,

    @InjectRepository(PomodoroSession)
    private readonly sessionRepository: Repository<PomodoroSession>,
  ) {}

  async getAdminOverview() {
    const [
      totalUsers,
      activeUsers,
      inactiveUsers,
    ] = await Promise.all([
      this.userRepository.count(),
      this.userRepository.count({ where: { isActive: true } }),
      this.userRepository.count({ where: { isActive: false } }),
    ]);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        inactive: inactiveUsers,
      },
    };
  }

  async getDashboard(userId: number) {
    const [
      totalTasks,
      pendingTasks,
      completedTasks,
      completedTasksToday,
      focusSessionsToday,
      focusTimeToday,
    ] = await Promise.all([
      this.taskRepository.count({
        where: { assignees: { id: userId } },
      }),

      this.taskRepository.count({
        where: {
          assignees: { id: userId },
          status: TaskStatus.PENDING,
        },
      }),

      this.taskRepository.count({
        where: {
          assignees: { id: userId },
          status: TaskStatus.COMPLETED,
        },
      }),

      this.taskRepository
        .createQueryBuilder('task')
        .innerJoin('task.assignees', 'assignedMember')
        .where('assignedMember.id = :userId', { userId })
        .andWhere('task.status = :status', {
          status: TaskStatus.COMPLETED,
        })
        .andWhere('task.completed_at >= CURDATE()')
        .andWhere('task.completed_at < CURDATE() + INTERVAL 1 DAY')
        .getCount(),

      this.sessionRepository
        .createQueryBuilder('session')
        .where('session.user_id = :userId', { userId })
        .andWhere('session.session_type = :type', {
          type: SessionType.FOCUS,
        })
        .andWhere('session.status = :status', {
          status: SessionStatus.COMPLETED,
        })
        .andWhere('session.started_at >= :start', {
          start: this.getTodayStart(),
        })
        .andWhere('session.started_at < :end', {
          end: this.getTomorrowStart(),
        })
        .getCount(),

      this.sessionRepository
        .createQueryBuilder('session')
        .select('COALESCE(SUM(session.actual_duration_seconds), 0)', 'total')
        .where('session.user_id = :userId', { userId })
        .andWhere('session.session_type = :type', {
          type: SessionType.FOCUS,
        })
        .andWhere('session.status = :status', {
          status: SessionStatus.COMPLETED,
        })
        .andWhere('session.started_at >= :start', {
          start: this.getTodayStart(),
        })
        .andWhere('session.started_at < :end', {
          end: this.getTomorrowStart(),
        })
        .getRawOne(),
    ]);

    const focusTimeSeconds = Number(focusTimeToday.total);

    const completionPercentage =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      tasks: {
        total: totalTasks,
        pending: pendingTasks,
        completed: completedTasks,
        completedToday: completedTasksToday,
        completionPercentage,
      },

      focus: {
        sessionsToday: focusSessionsToday,
        totalFocusSecondsToday: focusTimeSeconds,
        totalFocusMinutesToday: Math.round(focusTimeSeconds / 60),
      },
    };
  }

  async getStatistics(userId: number, period: 'daily' | 'weekly' | 'monthly') {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    let startDate: Date;
    let groupFormat: string;
    let totalPeriods: number;

    if (period === 'daily') {
      totalPeriods = 7;
      startDate = new Date(today);
      startDate.setDate(today.getDate() - 6);
      groupFormat = '%Y-%m-%d';
    } else if (period === 'weekly') {
      totalPeriods = 7;
      startDate = new Date(today);
      startDate.setDate(today.getDate() - 48);
      groupFormat = '%x-%v';
    } else {
      totalPeriods = 12;
      startDate = new Date(today.getFullYear(), today.getMonth() - 11, 1);
      groupFormat = '%Y-%m';
    }

    const startString = this.formatDate(startDate);

    const focusData = await this.sessionRepository
      .createQueryBuilder('session')
      .select(`DATE_FORMAT(session.started_at, '${groupFormat}')`, 'period')
      .addSelect('COUNT(*)', 'sessions')
      .addSelect(
        'COALESCE(SUM(session.actual_duration_seconds), 0)',
        'focusSeconds',
      )
      .where('session.user_id = :userId', { userId })
      .andWhere('session.session_type = :type', {
        type: SessionType.FOCUS,
      })
      .andWhere('session.status = :status', {
        status: SessionStatus.COMPLETED,
      })
      .andWhere('session.started_at >= :start', {
        start: `${startString} 00:00:00`,
      })
      .andWhere('session.started_at < :end', {
        end: this.getTomorrowStart(),
      })
      .groupBy('period')
      .orderBy('period', 'ASC')
      .getRawMany();

    const taskData = await this.taskRepository
      .createQueryBuilder('task')
      .select(`DATE_FORMAT(task.completed_at, '${groupFormat}')`, 'period')
      .addSelect('COUNT(*)', 'completedTasks')
      .innerJoin('task.assignees', 'assignedMember')
      .where('assignedMember.id = :userId', { userId })
      .andWhere('task.status = :status', {
        status: TaskStatus.COMPLETED,
      })
      .andWhere('task.completed_at >= :start', {
        start: `${startString} 00:00:00`,
      })
      .andWhere('task.completed_at < :end', {
        end: this.getTomorrowStart(),
      })
      .groupBy('period')
      .orderBy('period', 'ASC')
      .getRawMany();

    const results = [];

    for (let i = 0; i < totalPeriods; i++) {
      const date = new Date(startDate);

      if (period === 'daily') {
        date.setDate(date.getDate() + i);
      } else if (period === 'weekly') {
        date.setDate(date.getDate() + i * 7);
      } else {
        date.setMonth(date.getMonth() + i);
      }

      const key =
        period === 'daily'
          ? this.formatDate(date)
          : period === 'weekly'
            ? `${date.getFullYear()}-${String(this.getISOWeek(date)).padStart(
                2,
                '0',
              )}`
            : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
                2,
                '0',
              )}`;

      const focus = focusData.find((item) => item.period === key);

      const tasks = taskData.find((item) => item.period === key);

      results.push({
        period: key,
        focusSessions: Number(focus?.sessions ?? 0),
        focusMinutes: Math.round(Number(focus?.focusSeconds ?? 0) / 60),
        completedTasks: Number(tasks?.completedTasks ?? 0),
      });
    }

    return {
      period,
      data: results,
    };
  }

  private formatDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private getISOWeek(date: Date): number {
    const target = new Date(date);

    target.setHours(0, 0, 0, 0);
    target.setDate(target.getDate() + 3 - ((target.getDay() + 6) % 7));

    const firstThursday = new Date(target.getFullYear(), 0, 4);

    return (
      1 +
      Math.round(
        ((target.getTime() - firstThursday.getTime()) / 86400000 -
          3 +
          ((firstThursday.getDay() + 6) % 7)) /
          7,
      )
    );
  }

  private getTodayStart(): string {
    return `${this.getTodayDate()} 00:00:00`;
  }

  private getTomorrowStart(): string {
    const date = new Date();
    date.setDate(date.getDate() + 1);

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(date.getDate()).padStart(2, '0')} 00:00:00`;
  }

  private getTodayDate(): string {
    const date = new Date();

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
