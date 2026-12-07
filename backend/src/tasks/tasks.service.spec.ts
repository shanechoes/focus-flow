import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Task, TaskPriority, TaskStatus } from '../entities/task.entity';
import { TaskNotificationService } from './task-notification.service';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
  let service: TasksService;
  let taskRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
  };
  let taskNotificationService: {
    sendTaskCompletedNotification: jest.Mock;
  };

  beforeEach(async () => {
    taskRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
    };
    taskNotificationService = {
      sendTaskCompletedNotification: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        {
          provide: getRepositoryToken(Task),
          useValue: taskRepository,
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

  it('sends a supervisor notification when an assigned task is completed', async () => {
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
    taskNotificationService.sendTaskCompletedNotification.mockResolvedValue(
      undefined,
    );

    const result = await service.complete(1, 2, 'employee@example.com');

    expect(taskNotificationService.sendTaskCompletedNotification).toHaveBeenCalledWith(
      task,
      'employee@example.com',
    );
    expect(result.notification.status).toBe('sent');
    expect(task.status).toBe(TaskStatus.COMPLETED);
  });

  it('reports a notification failure without reverting task completion', async () => {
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
    taskNotificationService.sendTaskCompletedNotification.mockRejectedValue(
      new Error('SMTP connection failed'),
    );

    const result = await service.complete(1, 2, 'employee@example.com');

    expect(result.status).toBe(TaskStatus.COMPLETED);
    expect(result.notification.status).toBe('failed');
    expect(result.notification.message).toContain('email pemberitahuan gagal');
  });
});
