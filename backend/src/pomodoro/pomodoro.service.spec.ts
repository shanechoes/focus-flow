import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PomodoroService } from './pomodoro.service';
import { PomodoroSession } from '../entities/pomodoro-session.entity';
import { UserSetting } from '../entities/user-setting.entity';
import { Task } from '../entities/task.entity';

describe('PomodoroService', () => {
  let service: PomodoroService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PomodoroService,
        { provide: getRepositoryToken(PomodoroSession), useValue: {} },
        { provide: getRepositoryToken(UserSetting), useValue: {} },
        { provide: getRepositoryToken(Task), useValue: {} },
      ],
    }).compile();

    service = module.get<PomodoroService>(PomodoroService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
