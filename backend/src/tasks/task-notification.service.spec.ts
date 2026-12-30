import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

import { Task } from '../entities/task.entity';
import { TaskNotificationService } from './task-notification.service';

describe('TaskNotificationService', () => {
  let service: TaskNotificationService;
  let sendMail: jest.Mock;

  beforeEach(() => {
    const configService = new ConfigService({
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'sender@example.com',
      SMTP_PASS: 'test-password',
    });
    sendMail = jest.fn().mockResolvedValue({});
    jest.spyOn(nodemailer, 'createTransport').mockReturnValue({
      sendMail,
    } as ReturnType<typeof nodemailer.createTransport>);
    service = new TaskNotificationService(configService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uses the selected supervisors current emails instead of a stale task email', async () => {
    const task = Object.assign(new Task(), {
      title: 'Build website section',
      supervisorEmail: 'third@example.com',
      notificationSupervisors: [
        { email: 'current.supervisor@example.com' },
        { email: 'another.supervisor@example.com' },
      ],
    });

    await service.sendTaskCompletedNotification(task, 'member@example.com');

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: [
          'current.supervisor@example.com',
          'another.supervisor@example.com',
        ],
      }),
    );
  });

  it('uses the legacy task email when no supervisor account is selected', async () => {
    const task = Object.assign(new Task(), {
      title: 'Build website section',
      supervisorEmail: 'legacy.supervisor@example.com',
      notificationSupervisors: [],
    });

    await service.sendTaskCompletedNotification(task, 'member@example.com');

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ['legacy.supervisor@example.com'],
      }),
    );
  });
});
