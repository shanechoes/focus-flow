import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

import { Task } from '../entities/task.entity';

export class TaskEmailConfigurationError extends Error {}

@Injectable()
export class TaskNotificationService {
  constructor(private readonly configService: ConfigService) {}

  async sendTaskCompletedNotification(
    task: Task,
    employeeEmail: string,
  ): Promise<void> {
    const selectedSupervisorEmails =
      task.notificationSupervisors?.map((supervisor) => supervisor.email) ?? [];
    const recipientEmails =
      selectedSupervisorEmails.length > 0
        ? selectedSupervisorEmails
        : task.supervisorEmail
          ? [task.supervisorEmail]
          : [];
    const supervisorEmails = [
      ...new Set(recipientEmails),
    ];

    if (supervisorEmails.length === 0) {
      throw new Error('Supervisor belum dipilih untuk tugas ini.');
    }

    const host = this.configService.get<string>('SMTP_HOST');
    const port = Number(this.configService.get<string>('SMTP_PORT') ?? 587);
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');
    const from = this.configService.get<string>('SMTP_FROM') || user;
    const secureSetting = this.configService.get<string>('SMTP_SECURE');

    if (!host || !user || !pass || !from || !Number.isInteger(port) || port < 1) {
      throw new TaskEmailConfigurationError(
        'Konfigurasi SMTP belum lengkap. Atur SMTP_HOST, SMTP_PORT, SMTP_USER, dan SMTP_PASS di backend .env.',
      );
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure:
        secureSetting === undefined
          ? port === 465
          : secureSetting.toLowerCase() === 'true',
      auth: { user, pass },
    });

    const completedAt = task.completedAt ?? new Date();

    await transporter.sendMail({
      from,
      to: supervisorEmails,
      subject: `Tugas selesai: ${task.title}`,
      text: [
        'Halo,',
        '',
        'Tugas yang diberikan telah diselesaikan.',
        `Tugas: ${task.title}`,
        `Pegawai: ${employeeEmail}`,
        `Waktu selesai: ${completedAt.toLocaleString('id-ID')}`,
        '',
        'Notifikasi otomatis dari VeloTask.',
      ].join('\n'),
    });
  }
}

