import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Task, TaskPriority, TaskStatus } from '../entities/task.entity';
import { PomodoroSession } from '../entities/pomodoro-session.entity';
import { UserRole } from '../entities/user.entity';
import { TasksService } from './tasks.service';
import { TaskNotificationService } from './task-notification.service';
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
    getManyAndCount: jest.Mock;
    innerJoin: jest.Mock;
    leftJoin: jest.Mock;
    orderBy: jest.Mock;
    skip: jest.Mock;
    take: jest.Mock;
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
  let taskNotificationService: {
    sendTaskCompletedNotification: jest.Mock;
  };

  beforeEach(async () => {
    taskListQuery = {
      addSelect: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      innerJoin: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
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
    taskNotificationService = {
      sendTaskCompletedNotification: jest.fn().mockResolvedValue(undefined),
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
        {
          provide: TaskNotificationService,
          useValue: taskNotificationService,
        },
      ],
    }).compile();

    service = module.get<TasksService>(TasksService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns not found when a task has no image', async () => {
    taskRepository.findOne.mockResolvedValue(
      Object.assign(new Task(), { id: 1, imagePath: null }),
    );

    await expect(
      service.getImage(1, 2, UserRole.MEMBER),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('checks task ownership before returning an image', async () => {
    taskRepository.findOne.mockResolvedValue(null);

    await expect(
      service.getImage(1, 999, UserRole.MEMBER),
    ).rejects.toBeInstanceOf(NotFoundException);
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
    expect(taskListQuery.innerJoin).toHaveBeenCalledWith(
      'task.assignees',
      'assignedMember',
    );
    expect(taskListQuery.where).toHaveBeenCalledWith(
      'assignedMember.id = :userId',
      { userId: 2 },
    );
  });

  it('returns self-owned tasks from the personal endpoint', async () => {
    await service.findPersonal(3, UserRole.SUPERVISOR, {});

    expect(taskListQuery.where).toHaveBeenCalledWith(
      'task.user_id = :userId AND task.supervisor_id IS NULL',
      { userId: 3 },
    );
  });

  it('shows owned and collaborative tasks in the supervisor team list', async () => {
    await service.findAll(3, UserRole.SUPERVISOR, {});

    expect(taskListQuery.where).toHaveBeenCalledWith(
      '(task.supervisor_id = :userId OR notificationSupervisor.id = :userId)',
      { userId: 3 },
    );
  });

  it('filters and paginates tasks for the admin oversight view', async () => {
    const task = Object.assign(new Task(), { id: 9, title: 'Review report' });
    taskListQuery.getManyAndCount.mockResolvedValue([[task], 11]);

    await expect(
      service.findAllForAdmin({
        status: TaskStatus.PENDING,
        priority: TaskPriority.HIGH,
        userId: 4,
        overdue: 'true',
        page: 2,
        limit: 5,
      }),
    ).resolves.toEqual({
      data: [task],
      total: 11,
      page: 2,
      limit: 5,
    });

    expect(taskListQuery.andWhere).toHaveBeenCalledWith(
      '(taskAssignee.id = :userId OR (task.user_id = :userId AND task.supervisor_id IS NULL))',
      { userId: 4 },
    );
    expect(taskListQuery.andWhere).toHaveBeenCalledWith(
      'task.deadline < CURRENT_TIMESTAMP',
    );
    expect(taskListQuery.skip).toHaveBeenCalledWith(5);
    expect(taskListQuery.take).toHaveBeenCalledWith(5);
  });

  it('emails the task supervisor when a member completes a task', async () => {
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
    usersService.findById.mockResolvedValue({
      id: 2,
      email: 'member@example.com',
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
    expect(taskNotificationService.sendTaskCompletedNotification).toHaveBeenCalledWith(
      task,
      'member@example.com',
    );
  });

  it('emails every selected supervisor when a member completes a task', async () => {
    const supervisors = [
      { id: 3, name: 'First Supervisor', email: 'first@example.com' },
      { id: 4, name: 'Second Supervisor', email: 'second@example.com' },
    ];
    const task = Object.assign(new Task(), {
      id: 1,
      userId: 2,
      title: 'Build website section',
      supervisorEmail: null,
      notificationSupervisors: supervisors,
      status: TaskStatus.PENDING,
    });
    usersService.findById.mockResolvedValue({
      id: 2,
      email: 'member@example.com',
    });
    taskRepository.findOne.mockResolvedValue(task);
    taskRepository.save.mockImplementation(async (savedTask) => savedTask);

    await service.complete(1, 2, UserRole.MEMBER);

    expect(taskNotificationService.sendTaskCompletedNotification).toHaveBeenCalledWith(
      task,
      'member@example.com',
    );
    expect(taskRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        relations: { notificationSupervisors: true },
      }),
    );
  });

  it('does not send an email when a task has no supervisor email', async () => {
    const task = Object.assign(new Task(), {
      id: 1,
      userId: 2,
      title: 'Build website section',
      supervisorEmail: null,
      status: TaskStatus.PENDING,
    });
    taskRepository.findOne.mockResolvedValue(task);
    taskRepository.save.mockImplementation(async (savedTask) => savedTask);

    await service.complete(1, 2, UserRole.MEMBER);

    expect(taskNotificationService.sendTaskCompletedNotification).not.toHaveBeenCalled();
  });

  it('reports an email failure after marking the task completed', async () => {
    const task = Object.assign(new Task(), {
      id: 1,
      userId: 2,
      title: 'Build website section',
      supervisorEmail: 'boss@example.com',
      status: TaskStatus.PENDING,
    });
    usersService.findById.mockResolvedValue({
      id: 2,
      email: 'member@example.com',
    });
    taskRepository.findOne.mockResolvedValue(task);
    taskRepository.save.mockImplementation(async (savedTask) => savedTask);
    taskNotificationService.sendTaskCompletedNotification.mockRejectedValue(
      new Error('SMTP unavailable'),
    );

    await expect(
      service.complete(1, 2, UserRole.MEMBER),
    ).rejects.toThrow('email notifikasi gagal dikirim');
    expect(task.status).toBe(TaskStatus.COMPLETED);
  });

  it('does not send duplicate notifications for an already completed task', async () => {
    const task = Object.assign(new Task(), {
      id: 1,
      userId: 2,
      title: 'Build website section',
      supervisorEmail: 'boss@example.com',
      status: TaskStatus.COMPLETED,
    });
    taskRepository.findOne.mockResolvedValue(task);
    taskRepository.save.mockImplementation(async (savedTask) => savedTask);

    await service.complete(1, 2, UserRole.MEMBER);

    expect(taskNotificationService.sendTaskCompletedNotification).not.toHaveBeenCalled();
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
      isActive: true,
    };
    const supervisor = {
      id: 3,
      email: 'supervisor@example.com',
      role: UserRole.SUPERVISOR,
      isActive: true,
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
        assignees: [member],
      }),
    );
    expect(task.userId).toBe(8);
  });

  it('assigns one shared task to multiple active members', async () => {
    const members = [
      { id: 8, role: UserRole.MEMBER, isActive: true },
      { id: 9, role: UserRole.MEMBER, isActive: true },
    ];
    const supervisor = {
      id: 3,
      email: 'supervisor@example.com',
      role: UserRole.SUPERVISOR,
      isActive: true,
    };
    usersService.findById
      .mockResolvedValueOnce(members[0])
      .mockResolvedValueOnce(members[1])
      .mockResolvedValueOnce(supervisor);
    taskRepository.save.mockImplementation(async (task) => task);

    await service.create(
      { title: 'Prepare workshop', assigneeIds: [8, 9] },
      3,
      UserRole.SUPERVISOR,
    );

    expect(taskRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 8,
        supervisorId: 3,
        assignees: members,
      }),
    );
  });

  it('updates the shared assignees of a team task', async () => {
    const task = Object.assign(new Task(), {
      id: 12,
      userId: 8,
      supervisorId: 3,
    });
    const members = [
      { id: 9, role: UserRole.MEMBER, isActive: true },
      { id: 10, role: UserRole.MEMBER, isActive: true },
    ];
    taskRepository.findOne.mockResolvedValue(task);
    usersService.findById
      .mockResolvedValueOnce(members[0])
      .mockResolvedValueOnce(members[1]);
    taskRepository.save.mockImplementation(async (savedTask) => savedTask);

    await service.update(
      12,
      { assigneeIds: [9, 10] },
      3,
      UserRole.SUPERVISOR,
    );

    expect(task.userId).toBe(9);
    expect(task.assignees).toEqual(members);
  });

  it('creates a personal task owned by the supervisor', async () => {
    taskRepository.save.mockImplementation(async (task) => task);

    const task = await service.createPersonal(
      { title: 'Review weekly goals' },
      3,
      UserRole.SUPERVISOR,
    );

    expect(taskRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Review weekly goals',
        userId: 3,
        supervisorId: null,
        supervisorEmail: null,
        notificationSupervisors: [],
        assignees: [],
      }),
    );
    expect(task.userId).toBe(3);
  });

  it('does not allow members to create personal supervisor tasks', async () => {
    await expect(
      service.createPersonal(
        { title: 'Unauthorized personal task' },
        2,
        UserRole.MEMBER,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lets supervisors complete their own personal tasks', async () => {
    const task = Object.assign(new Task(), {
      id: 5,
      userId: 3,
      supervisorId: null,
      status: TaskStatus.PENDING,
    });
    taskRepository.findOne.mockResolvedValue(task);
    taskRepository.save.mockImplementation(async (savedTask) => savedTask);

    const result = await service.complete(5, 3, UserRole.SUPERVISOR);

    expect(result.status).toBe(TaskStatus.COMPLETED);
  });

  it('saves selected Supervisor accounts as task notification recipients', async () => {
    const supervisors = [
      {
        id: 3,
        name: 'First Supervisor',
        email: 'first@example.com',
        role: UserRole.SUPERVISOR,
        isActive: true,
      },
      {
        id: 4,
        name: 'Second Supervisor',
        email: 'second@example.com',
        role: UserRole.SUPERVISOR,
        isActive: true,
      },
    ];
    usersService.findById
      .mockResolvedValueOnce(supervisors[0])
      .mockResolvedValueOnce(supervisors[1]);
    taskRepository.save.mockImplementation(async (task) => task);

    await service.create(
      { title: 'Prepare report', supervisorIds: [3, 4] },
      2,
      UserRole.MEMBER,
    );

    expect(taskRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 2,
        notificationSupervisors: supervisors,
        assignees: [{ id: 2 }],
      }),
    );
  });

  it('rejects selected accounts that are not Supervisors', async () => {
    usersService.findById.mockResolvedValue({
      id: 3,
      role: UserRole.MEMBER,
    });

    await expect(
      service.create(
        { title: 'Prepare report', supervisorIds: [3] },
        2,
        UserRole.MEMBER,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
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
