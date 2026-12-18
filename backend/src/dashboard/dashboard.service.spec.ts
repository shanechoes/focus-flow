import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DashboardService } from './dashboard.service';
import { Task } from '../entities/task.entity';
import { PomodoroSession } from '../entities/pomodoro-session.entity';
import { User } from '../entities/user.entity';

describe('DashboardService', () => {
  let service: DashboardService;
  let userRepository: { count: jest.Mock };
  let taskRepository: {
    count: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let overdueQuery: {
    andWhere: jest.Mock;
    getCount: jest.Mock;
    innerJoin: jest.Mock;
    where: jest.Mock;
  };

  beforeEach(async () => {
    userRepository = { count: jest.fn() };
    overdueQuery = {
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(0),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
    };
    taskRepository = {
      count: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(overdueQuery),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: getRepositoryToken(Task), useValue: taskRepository },
        {
          provide: getRepositoryToken(PomodoroSession),
          useValue: { createQueryBuilder: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<DashboardService>(DashboardService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns aggregate active-user metrics for admins', async () => {
    userRepository.count
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(8)
      .mockResolvedValueOnce(2);

    await expect(service.getAdminOverview()).resolves.toEqual({
      users: { total: 10, active: 8, inactive: 2 },
    });
  });
});
