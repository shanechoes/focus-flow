import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Task } from '../entities/task.entity';
import { PomodoroSession, SessionType } from '../entities/pomodoro-session.entity';
import { TimerPreset, UserSetting } from '../entities/user-setting.entity';
import { PomodoroService } from './pomodoro.service';

describe('PomodoroService', () => {
  let service: PomodoroService;
  let taskRepository: { findOne: jest.Mock };

  beforeEach(async () => {
    const sessionRepository = {
      create: jest.fn((session) => session),
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn(async (session) => ({ id: 12, ...session })),
    };
    const settingsRepository = {
      findOne: jest.fn().mockResolvedValue({
        userId: 7,
        timerPreset: TimerPreset.POMODORO,
        focusDuration: 25,
        shortBreakDuration: 5,
        longBreakDuration: 15,
        sessionsBeforeLongBreak: 4,
      }),
    };
    taskRepository = {
      findOne: jest.fn().mockResolvedValue({ id: 44 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PomodoroService,
        {
          provide: getRepositoryToken(PomodoroSession),
          useValue: sessionRepository,
        },
        {
          provide: getRepositoryToken(UserSetting),
          useValue: settingsRepository,
        },
        {
          provide: getRepositoryToken(Task),
          useValue: taskRepository,
        },
      ],
    }).compile();

    service = module.get<PomodoroService>(PomodoroService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('lets an assigned member start a focus session on a shared task', async () => {
    await service.startSession(7, {
      sessionType: SessionType.FOCUS,
      taskId: 44,
    });

    expect(taskRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.arrayContaining([
          { id: 44, assignees: { id: 7 } },
          expect.objectContaining({ id: 44, userId: 7 }),
        ]),
      }),
    );
  });
});
