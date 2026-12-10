import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import { Task, TaskPriority, TaskStatus } from '../entities/task.entity';
import { PomodoroSession } from '../entities/pomodoro-session.entity';
import { UserRole } from '../entities/user.entity';
import { TasksService } from './tasks.service';
import { UsersService } from '../users/users.service';

describe('TasksService', () => {
  let service: TasksService;
  let taskRepository: {
    create: jest.Mock;
    createQueryBuilder: jest.Mock;
    findOne: jest.Mock;
    save: jest.Mock;
  };
  let taskListQuery: {
    addSelect: jest.Mock;
    addOrderBy: jest.Mock;
    getMany: jest.Mock;
    leftJoin: jest.Mock;
    orderBy: jest.Mock;
    where: jest.Mock;
    andWhere: jest.Mock;
  };
  let sessionRepository: {
    createQueryBuilder: jest.Mock;
  };
  let sessionSummaryQuery: {
    addSelect: jest.Mock;
    andWhere: jest.Mock;
    getRawMany: jest.Mock;
    groupBy: jest.Mock;
    select: jest.Mock;
    setParameters: jest.Mock;
    where: jest.Mock;
  };
  let usersService: {
    findById: jest.Mock;
  };

  beforeEach(async () => {
    taskListQuery = {
      addSelect: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      leftJoin: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
    };
    sessionSummaryQuery = {
      addSelect: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
      groupBy: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      setParameters: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
    };
    taskRepository = {
      create: jest.fn((task) => Object.assign(new Task(), task)),
      createQueryBuilder: jest.fn().mockReturnValue(taskListQuery),
      findOne: jest.fn(),
      save: jest.fn(),
    };
    sessionRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(sessionSummaryQuery),
    };
    usersService = {
      findById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        {
          provide: getRepositoryToken(Task),
          useValue: taskRepository,
        },
        {
          provide: getRepositoryToken(PomodoroSession),
          useValue: sessionRepository,
        },
        {
          provide: UsersService,
          useValue: usersService,
        },
      ],
    }).compile();

    service = module.get<TasksService>(TasksService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('adds total focus time to each task', async () => {
    const task = Object.assign(new Task(), { id: 4, title: 'Write report' });
    taskListQuery.getMany.mockResolvedValue([task]);
    sessionSummaryQuery.getRawMany.mockResolvedValue([
      { taskId: '4', totalFocusSeconds: '3725' },
    ]);

    const result = await service.findAll(2, UserRole.MEMBER, {});

    expect(result).toEqual([
      expect.objectContaining({
        id: 4,
        totalFocusSeconds: 3725,
      }),
    ]);
    expect(sessionSummaryQuery.where).toHaveBeenCalledWith(
      'session.task_id IN (:...taskIds)',
      { taskIds: [4] },
    );
  });

  it('completes a task without sending an email notification', async () => {
    const task = Object.assign(new Task(), {
      id: 1,
      userId: 2,
      title: 'Build website section',
      description: null,
      supervisorEmail: 'boss@example.com',
      deadline: null,
      priority: TaskPriority.MEDIUM,
      status: TaskStatus.PENDING,
      completedAt: null,
    });
    taskRepository.findOne.mockResolvedValue(task);
    taskRepository.save.mockImplementation(async (savedTask) => savedTask);

    const result = await service.complete(
      1,
      2,
      UserRole.MEMBER,
    );

    expect(task.status).toBe(TaskStatus.COMPLETED);
    expect(result).toBe(task);
  });

  it('marks a pending task as in progress', async () => {
    const task = Object.assign(new Task(), {
      id: 1,
      userId: 2,
      status: TaskStatus.PENDING,
      completedAt: null,
      startedAt: null,
    });
    taskRepository.findOne.mockResolvedValue(task);
    taskRepository.save.mockImplementation(async (savedTask) => savedTask);

    const result = await service.start(1, 2, UserRole.MEMBER);

    expect(task.status).toBe(TaskStatus.IN_PROGRESS);
    expect(task.completedAt).toBeNull();
    expect(task.startedAt).toBeInstanceOf(Date);
    expect(result).toBe(task);
  });

  it('clears the start date when returning a task to Pending', async () => {
    const task = Object.assign(new Task(), {
      id: 1,
      userId: 2,
      status: TaskStatus.IN_PROGRESS,
      completedAt: null,
      startedAt: new Date('2026-12-10T01:00:00.000Z'),
    });
    taskRepository.findOne.mockResolvedValue(task);
    taskRepository.save.mockImplementation(async (savedTask) => savedTask);

    await service.restore(1, 2, UserRole.MEMBER);

    expect(task.status).toBe(TaskStatus.PENDING);
    expect(task.startedAt).toBeNull();
  });

  it('lets supervisors assign tasks to members', async () => {
    const member = {
      id: 8,
      role: UserRole.MEMBER,
    };
    const supervisor = {
      id: 3,
      email: 'supervisor@example.com',
      role: UserRole.SUPERVISOR,
    };
    usersService.findById
      .mockResolvedValueOnce(member)
      .mockResolvedValueOnce(supervisor);
    taskRepository.save.mockImplementation(async (task) => task);

    const task = await service.create(
      { title: 'Prepare report', assigneeId: 8 },
      3,
      UserRole.SUPERVISOR,
    );

    expect(taskRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Prepare report',
        userId: 8,
        supervisorId: 3,
        supervisorEmail: 'supervisor@example.com',
      }),
    );
    expect(task.userId).toBe(8);
  });

  it('does not let members assign tasks to other users', async () => {
    await expect(
      service.create(
        { title: 'Unauthorized assignment', assigneeId: 8 },
        2,
        UserRole.MEMBER,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
