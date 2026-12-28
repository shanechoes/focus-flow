import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';

import {
  PomodoroSession,
  SessionType,
  SessionStatus,
} from '../entities/pomodoro-session.entity';

import { UserSetting, TimerPreset } from '../entities/user-setting.entity';

import { Task } from '../entities/task.entity';

import { StartSessionDto } from './dto/start-session.dto';
import { UpdatePomodoroSettingsDto } from './dto/update-pomodoro-settings.dto';
import { GetSessionsQueryDto } from './dto/get-sessions-query.dto';

@Injectable()
export class PomodoroService {
  constructor(
    @InjectRepository(PomodoroSession)
    private readonly sessionRepository: Repository<PomodoroSession>,

    @InjectRepository(UserSetting)
    private readonly settingsRepository: Repository<UserSetting>,

    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
  ) {}

  // =========================================
  // PRESET TIMER
  // =========================================

  private readonly presets: Partial<
    Record<
      TimerPreset,
      {
        focusDuration: number;
        shortBreakDuration: number;
        longBreakDuration: number;
        sessionsBeforeLongBreak: number;
      }
    >
  > = {
    [TimerPreset.POMODORO]: {
      focusDuration: 25,
      shortBreakDuration: 5,
      longBreakDuration: 15,
      sessionsBeforeLongBreak: 4,
    },

    [TimerPreset.READING]: {
      focusDuration: 60,
      shortBreakDuration: 5,
      longBreakDuration: 20,
      sessionsBeforeLongBreak: 3,
    },

    [TimerPreset.SPRINT]: {
      focusDuration: 15,
      shortBreakDuration: 3,
      longBreakDuration: 10,
      sessionsBeforeLongBreak: 4,
    },
  };

  // =========================================
  // SETTINGS
  // =========================================

  private async getOrCreateSettings(userId: number): Promise<UserSetting> {
    let settings = await this.settingsRepository.findOne({
      where: { userId },
    });

    if (!settings) {
      settings = this.settingsRepository.create({
        userId,
        timerPreset: TimerPreset.POMODORO,
        focusDuration: 25,
        shortBreakDuration: 5,
        longBreakDuration: 15,
        sessionsBeforeLongBreak: 4,
      });

      settings = await this.settingsRepository.save(settings);
    }

    return settings;
  }

  async getSettings(userId: number) {
    const settings = await this.getOrCreateSettings(userId);
    const preset =
      settings.timerPreset === TimerPreset.CUSTOM
        ? undefined
        : this.presets[settings.timerPreset];

    return {
      timerPreset: settings.timerPreset,
      focusDuration: preset?.focusDuration ?? settings.focusDuration,
      shortBreakDuration:
        preset?.shortBreakDuration ?? settings.shortBreakDuration,
      longBreakDuration:
        preset?.longBreakDuration ?? settings.longBreakDuration,
      sessionsBeforeLongBreak:
        preset?.sessionsBeforeLongBreak ?? settings.sessionsBeforeLongBreak,
      customSettings: {
        focusDuration: settings.focusDuration,
        shortBreakDuration: settings.shortBreakDuration,
        longBreakDuration: settings.longBreakDuration,
        sessionsBeforeLongBreak: settings.sessionsBeforeLongBreak,
      },
    };
  }

  async updateSettings(userId: number, dto: UpdatePomodoroSettingsDto) {
    const activeSession = await this.sessionRepository.findOne({
      where: {
        userId,
        status: In([SessionStatus.RUNNING, SessionStatus.PAUSED]),
      },
    });

    if (activeSession) {
      throw new ConflictException(
        'Selesaikan atau hentikan sesi aktif sebelum mengubah pengaturan timer.',
      );
    }

    const settings = await this.getOrCreateSettings(userId);

    if (dto.timerPreset) {
      settings.timerPreset = dto.timerPreset;
    }

    if (dto.focusDuration !== undefined) {
      settings.focusDuration = dto.focusDuration;
    }

    if (dto.shortBreakDuration !== undefined) {
      settings.shortBreakDuration = dto.shortBreakDuration;
    }

    if (dto.longBreakDuration !== undefined) {
      settings.longBreakDuration = dto.longBreakDuration;
    }

    if (dto.sessionsBeforeLongBreak !== undefined) {
      settings.sessionsBeforeLongBreak = dto.sessionsBeforeLongBreak;
    }

    return this.settingsRepository.save(settings);
  }

  // =========================================
  // TIMER HELPER
  // =========================================

  private getElapsedSeconds(
    session: PomodoroSession,
    currentTime = new Date(),
  ): number {
    const endTime =
      session.status === SessionStatus.PAUSED ? session.pausedAt : currentTime;

    if (!endTime) {
      return 0;
    }

    const elapsed =
      Math.floor((endTime.getTime() - session.startedAt.getTime()) / 1000) -
      session.totalPausedSeconds;

    return Math.max(0, elapsed);
  }

  private getRemainingSeconds(session: PomodoroSession): number {
    if (session.status === SessionStatus.PAUSED) {
      return Math.max(
        0,
        session.plannedDurationSeconds - this.getElapsedSeconds(session),
      );
    }

    return Math.max(
      0,
      session.plannedDurationSeconds - this.getElapsedSeconds(session),
    );
  }

  private getDuration(sessionType: SessionType, settings: UserSetting): number {
    const preset =
      settings.timerPreset === TimerPreset.CUSTOM
        ? undefined
        : this.presets[settings.timerPreset];
    let minutes: number;

    switch (sessionType) {
      case SessionType.FOCUS:
        minutes = preset?.focusDuration ?? settings.focusDuration;
        break;

      case SessionType.SHORT_BREAK:
        minutes = preset?.shortBreakDuration ?? settings.shortBreakDuration;
        break;

      case SessionType.LONG_BREAK:
        minutes = preset?.longBreakDuration ?? settings.longBreakDuration;
        break;

      default:
        throw new BadRequestException('Jenis sesi tidak valid.');
    }

    return minutes * 60;
  }

  // =========================================
  // ACTIVE SESSION
  // =========================================

  async getActiveSession(userId: number) {
    const session = await this.sessionRepository.findOne({
      where: {
        userId,
        status: In([SessionStatus.RUNNING, SessionStatus.PAUSED]),
      },
    });

    if (!session) {
      return null;
    }

    // Jika waktu Focus sudah habis,
    // tandai sesi sebagai Completed.
    if (
      session.status === SessionStatus.RUNNING &&
      this.getElapsedSeconds(session) >= session.plannedDurationSeconds
    ) {
      return this.completeSession(userId, session.id);
    }

    return {
      ...session,
      remainingSeconds: this.getRemainingSeconds(session),
      ...(session.sessionType !== SessionType.FOCUS
        ? { continuationTaskId: await this.getContinuationTaskId(session) }
        : {}),
    };
  }

  // =========================================
  // START SESSION
  // =========================================

  async startSession(userId: number, dto: StartSessionDto) {
    const activeSession = await this.sessionRepository.findOne({
      where: {
        userId,
        status: In([SessionStatus.RUNNING, SessionStatus.PAUSED]),
      },
    });

    if (activeSession) {
      throw new ConflictException(
        'Masih ada sesi aktif. Selesaikan atau hentikan sesi tersebut terlebih dahulu.',
      );
    }

    const settings = await this.getOrCreateSettings(userId);

    let taskId: number | null = null;

    if (dto.sessionType === SessionType.FOCUS) {
      if (dto.taskId !== undefined) {
        const task = await this.taskRepository.findOne({
          where: {
            id: dto.taskId,
            userId,
          },
        });

        if (!task) {
          throw new NotFoundException('Tugas tidak ditemukan.');
        }

        taskId = task.id;
      }
    } else if (dto.taskId !== undefined) {
      throw new BadRequestException(
        'Tugas hanya dapat dihubungkan dengan sesi Focus.',
      );
    }

    const session = this.sessionRepository.create({
      userId,
      taskId,
      sessionType: dto.sessionType,
      plannedDurationSeconds: this.getDuration(dto.sessionType, settings),
      actualDurationSeconds: 0,
      startedAt: new Date(),
      endedAt: null,
      pausedAt: null,
      totalPausedSeconds: 0,
      status: SessionStatus.RUNNING,
    });

    const savedSession = await this.sessionRepository.save(session);

    return {
      message: 'Sesi berhasil dimulai.',
      session: savedSession,
      remainingSeconds: savedSession.plannedDurationSeconds,
    };
  }

  // =========================================
  // PAUSE SESSION
  // =========================================

  async pauseSession(userId: number, sessionId: number) {
    const session = await this.findSession(userId, sessionId);

    if (session.status !== SessionStatus.RUNNING) {
      throw new BadRequestException(
        'Hanya sesi yang sedang berjalan yang dapat di-pause.',
      );
    }

    if (this.getElapsedSeconds(session) >= session.plannedDurationSeconds) {
      throw new BadRequestException(
        'Waktu sesi sudah habis. Selesaikan sesi terlebih dahulu.',
      );
    }

    session.status = SessionStatus.PAUSED;
    session.pausedAt = new Date();

    await this.sessionRepository.save(session);

    return {
      message: 'Sesi berhasil di-pause.',
      session,
      remainingSeconds: this.getRemainingSeconds(session),
    };
  }

  // =========================================
  // RESUME SESSION
  // =========================================

  async resumeSession(userId: number, sessionId: number) {
    const session = await this.findSession(userId, sessionId);

    if (session.status !== SessionStatus.PAUSED || !session.pausedAt) {
      throw new BadRequestException('Sesi tidak sedang dalam keadaan pause.');
    }

    const pauseDuration = Math.floor(
      (Date.now() - session.pausedAt.getTime()) / 1000,
    );

    session.totalPausedSeconds += Math.max(0, pauseDuration);

    session.pausedAt = null;
    session.status = SessionStatus.RUNNING;

    await this.sessionRepository.save(session);

    return {
      message: 'Sesi berhasil dilanjutkan.',
      session,
      remainingSeconds: this.getRemainingSeconds(session),
    };
  }

  // =========================================
  // COMPLETE SESSION
  // =========================================

  async completeSession(userId: number, sessionId: number) {
    const session = await this.findSession(userId, sessionId);

    if (session.status !== SessionStatus.RUNNING) {
      throw new BadRequestException(
        'Hanya sesi yang sedang berjalan yang dapat diselesaikan.',
      );
    }

    const elapsed = this.getElapsedSeconds(session);

    if (elapsed < session.plannedDurationSeconds) {
      throw new BadRequestException(
        'Timer belum selesai. Gunakan Interrupt jika ingin menghentikan lebih awal.',
      );
    }

    session.status = SessionStatus.COMPLETED;
    session.actualDurationSeconds = session.plannedDurationSeconds;

    // Simpan waktu saat timer seharusnya selesai,
    // bukan waktu ketika pengguna membuka halaman kembali.
    session.endedAt = new Date(
      session.startedAt.getTime() +
        (session.plannedDurationSeconds + session.totalPausedSeconds) * 1000,
    );

    session.pausedAt = null;

    await this.sessionRepository.save(session);

    let nextBreakType: SessionType | null = null;

    if (session.sessionType === SessionType.FOCUS) {
      const settings = await this.getOrCreateSettings(userId);

      const completedFocusCount =
        await this.getCompletedFocusCountSinceLastLongBreak(userId);

      nextBreakType =
        completedFocusCount >=
        (settings.timerPreset === TimerPreset.CUSTOM
          ? settings.sessionsBeforeLongBreak
          : (this.presets[settings.timerPreset]?.sessionsBeforeLongBreak ??
            settings.sessionsBeforeLongBreak))
          ? SessionType.LONG_BREAK
          : SessionType.SHORT_BREAK;
    }

    return {
      message: 'Sesi berhasil diselesaikan.',
      session,
      nextBreakType,
      ...(session.sessionType !== SessionType.FOCUS
        ? { continuationTaskId: await this.getContinuationTaskId(session) }
        : {}),
    };
  }

  // =========================================
  // INTERRUPT SESSION
  // =========================================

  async interruptSession(userId: number, sessionId: number) {
    const session = await this.findSession(userId, sessionId);

    if (
      session.status !== SessionStatus.RUNNING &&
      session.status !== SessionStatus.PAUSED
    ) {
      throw new BadRequestException('Sesi ini tidak dapat dihentikan.');
    }

    const now = new Date();

    session.actualDurationSeconds = this.getElapsedSeconds(session, now);

    session.endedAt = now;
    session.pausedAt = null;
    session.status = SessionStatus.INTERRUPTED;

    await this.sessionRepository.save(session);

    return {
      message: 'Sesi berhasil dihentikan.',
      session,
    };
  }

  // =========================================
  // SESSION HISTORY
  // =========================================

  async getSessions(userId: number, query: GetSessionsQueryDto) {
    const queryBuilder = this.sessionRepository
      .createQueryBuilder('session')
      .where('session.user_id = :userId', { userId });

    if (query.sessionType) {
      queryBuilder.andWhere('session.session_type = :sessionType', {
        sessionType: query.sessionType,
      });
    }

    if (query.from) {
      queryBuilder.andWhere('session.started_at >= :from', {
        from: `${query.from} 00:00:00`,
      });
    }

    if (query.to) {
      const [year, month, day] = query.to.split('-').map(Number);

      const nextDate = new Date(Date.UTC(year, month - 1, day + 1));

      const nextDayString = [
        nextDate.getUTCFullYear(),
        String(nextDate.getUTCMonth() + 1).padStart(2, '0'),
        String(nextDate.getUTCDate()).padStart(2, '0'),
      ].join('-');

      queryBuilder.andWhere('session.started_at < :to', {
        to: `${nextDayString} 00:00:00`,
      });
    }

    queryBuilder.orderBy('session.started_at', 'DESC');

    return queryBuilder.getMany();
  }

  // =========================================
  // HELPER: FIND SESSION
  // =========================================

  private async findSession(
    userId: number,
    sessionId: number,
  ): Promise<PomodoroSession> {
    const session = await this.sessionRepository.findOne({
      where: {
        id: sessionId,
        userId,
      },
    });

    if (!session) {
      throw new NotFoundException('Sesi tidak ditemukan.');
    }

    return session;
  }

  // =========================================
  // HELPER: FOCUS CYCLE
  // =========================================

  private async getCompletedFocusCountSinceLastLongBreak(
    userId: number,
  ): Promise<number> {
    const lastLongBreak = await this.sessionRepository.findOne({
      where: {
        userId,
        sessionType: SessionType.LONG_BREAK,
        status: SessionStatus.COMPLETED,
      },
      order: {
        endedAt: 'DESC',
      },
    });

    const queryBuilder = this.sessionRepository
      .createQueryBuilder('session')
      .where('session.user_id = :userId', { userId })
      .andWhere('session.session_type = :type', {
        type: SessionType.FOCUS,
      })
      .andWhere('session.status = :status', {
        status: SessionStatus.COMPLETED,
      });

    if (lastLongBreak?.endedAt) {
      queryBuilder.andWhere('session.started_at > :lastLongBreak', {
        lastLongBreak: lastLongBreak.endedAt,
      });
    }

    return queryBuilder.getCount();
  }

  private async getContinuationTaskId(
    breakSession: PomodoroSession,
  ): Promise<number | null> {
    const previousSession = await this.sessionRepository.findOne({
      where: {
        userId: breakSession.userId,
        id: LessThan(breakSession.id),
      },
      order: { id: 'DESC' },
    });

    if (
      previousSession?.sessionType !== SessionType.FOCUS ||
      previousSession.status !== SessionStatus.COMPLETED
    ) {
      return null;
    }

    return previousSession.taskId;
  }
}
