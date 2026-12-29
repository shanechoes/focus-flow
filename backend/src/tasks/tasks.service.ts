import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { existsSync, unlinkSync } from 'fs';
import { extname, resolve } from 'path';
import { randomUUID } from 'crypto';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  Task,
  TaskStatus,
} from '../entities/task.entity';
import {
  PomodoroSession,
  SessionStatus,
  SessionType,
} from '../entities/pomodoro-session.entity';
import { User, UserRole } from '../entities/user.entity';
import { UsersService } from '../users/users.service';

import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { GetTasksQueryDto } from './dto/get-tasks-query.dto';
import { TaskNotificationService } from './task-notification.service';
import { SupabaseStorageService } from '../storage/supabase-storage.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(PomodoroSession)
    private readonly sessionRepository: Repository<PomodoroSession>,
    private readonly usersService: UsersService,
    private readonly taskNotificationService: TaskNotificationService,
    private readonly storageService: SupabaseStorageService,
    private readonly configService: ConfigService,
  ) {}

  // 1. Mengambil daftar tugas
  async findAll(
    userId: number,
    role: UserRole,
    filters: GetTasksQueryDto,
  ) {
    const query = this.taskRepository
      .createQueryBuilder('task')
      .where(
        role === UserRole.SUPERVISOR
          ? 'task.supervisor_id = :userId'
          : 'task.user_id = :userId',
        { userId },
      );

    query
      .leftJoin('task.notificationSupervisors', 'notificationSupervisor')
      .addSelect([
        'notificationSupervisor.id',
        'notificationSupervisor.name',
        'notificationSupervisor.email',
      ]);

    if (role === UserRole.SUPERVISOR) {
      query
        .leftJoin('task.user', 'assignee')
        .addSelect(['assignee.id', 'assignee.name', 'assignee.email']);
    }

    if (filters.status) {
      query.andWhere('task.status = :status', {
        status: filters.status,
      });
    }

    if (filters.priority) {
      query.andWhere('task.priority = :priority', {
        priority: filters.priority,
      });
    }

    const tasks = await query
      .addSelect(
        `CASE task.priority
          WHEN 'High' THEN 1
          WHEN 'Medium' THEN 2
          WHEN 'Low' THEN 3
        END`,
        'priority_order',
      )
      .orderBy('priority_order', 'ASC')
      .addOrderBy('task.created_at', 'DESC')
      .getMany();

    if (tasks.length === 0) {
      return tasks;
    }

    const focusTimeRows = await this.sessionRepository
      .createQueryBuilder('session')
      .select('session.task_id', 'taskId')
      .addSelect(
        `SUM(
          CASE
            WHEN session.status = :runningStatus THEN
              GREATEST(
                TIMESTAMPDIFF(
                  SECOND,
                  session.started_at,
                  CURRENT_TIMESTAMP
                ) - session.total_paused_seconds,
                0
              )
            WHEN session.status = :pausedStatus THEN
              GREATEST(
                TIMESTAMPDIFF(
                  SECOND,
                  session.started_at,
                  session.paused_at
                ) - session.total_paused_seconds,
                0
              )
            ELSE session.actual_duration_seconds
          END
        )`,
        'totalFocusSeconds',
      )
      .where('session.task_id IN (:...taskIds)', {
        taskIds: tasks.map((task) => task.id),
      })
      .andWhere('session.session_type = :focusSessionType', {
        focusSessionType: SessionType.FOCUS,
      })
      .setParameters({
        runningStatus: SessionStatus.RUNNING,
        pausedStatus: SessionStatus.PAUSED,
      })
      .groupBy('session.task_id')
      .getRawMany<{ taskId: number | string; totalFocusSeconds: number | string }>();

    const focusTimeByTask = new Map(
      focusTimeRows.map((row) => [
        Number(row.taskId),
        Number(row.totalFocusSeconds ?? 0),
      ]),
    );

    return tasks.map((task) => ({
      ...task,
      totalFocusSeconds: focusTimeByTask.get(task.id) ?? 0,
    }));
  }

  // 2. Mengambil detail tugas
  async findOne(
    id: number,
    userId: number,
    role: UserRole,
    includeNotificationSupervisors = false,
  ) {
    const task = await this.taskRepository.findOne({
      where: {
        id,
        ...(role === UserRole.SUPERVISOR
          ? { supervisorId: userId }
          : { userId }),
      },
      relations: includeNotificationSupervisors
        ? { notificationSupervisors: true }
        : undefined,
    });

    if (!task) {
      throw new NotFoundException(
        'Tugas tidak ditemukan',
      );
    }

    return task;
  }

  async getImage(id: number, userId: number, role: UserRole) {
    const task = await this.findOne(id, userId, role);

    if (!task.imagePath) {
      throw new NotFoundException('Gambar tugas tidak ditemukan.');
    }

    if (task.imagePath.startsWith('uploads/tasks/')) {
      const uploadDirectory = resolve(process.cwd(), 'uploads', 'tasks');
      const filePath = resolve(process.cwd(), task.imagePath);

      if (
        !filePath.startsWith(uploadDirectory + '\\') &&
        !filePath.startsWith(uploadDirectory + '/')
      ) {
        throw new NotFoundException('Lokasi gambar tugas tidak valid.');
      }

      if (!existsSync(filePath)) {
        throw new NotFoundException('File gambar tugas tidak ditemukan.');
      }

      return {
        storage: 'local' as const,
        filePath,
        contentType: this.getImageContentType(filePath),
      };
    }

    return {
      storage: 'supabase' as const,
      buffer: await this.storageService.download(
        task.imagePath,
        this.getTaskBucket(),
      ),
      contentType: this.getImageContentType(task.imagePath),
    };
  }

  async updateImage(
    id: number,
    userId: number,
    role: UserRole,
    file: Express.Multer.File,
  ) {
    const task = await this.findOne(id, userId, role);
    const oldImage = task.imagePath;
    const newImage = `tasks/${id}/${randomUUID()}${extname(file.originalname).toLowerCase()}`;
    const bucketName = this.getTaskBucket();
    await this.storageService.upload(newImage, file, bucketName);
    task.imagePath = newImage;

    let updatedTask: Task;
    try {
      updatedTask = await this.taskRepository.save(task);
    } catch (error) {
      try {
        await this.storageService.remove(newImage, bucketName);
      } catch (cleanupError) {
        this.logger.error(
          'Gagal membersihkan gambar tugas baru dari Supabase Storage.',
          cleanupError instanceof Error ? cleanupError.stack : undefined,
        );
      }

      throw error;
    }

    if (oldImage) {
      try {
        await this.deleteTaskImage(oldImage);
      } catch (cleanupError) {
        this.logger.error(
          'Gagal menghapus gambar tugas lama dari storage.',
          cleanupError instanceof Error ? cleanupError.stack : undefined,
        );
      }
    }

    return {
      message: 'Gambar tugas berhasil diperbarui.',
      imagePath: updatedTask.imagePath,
    };
  }

  private getLocalTaskImagePath(imagePath: string): string {
    const uploadDirectory = resolve(process.cwd(), 'uploads', 'tasks');
    const filePath = resolve(process.cwd(), imagePath);

    if (
      !filePath.startsWith(uploadDirectory + '\\') &&
      !filePath.startsWith(uploadDirectory + '/')
    ) {
      throw new NotFoundException('Lokasi gambar tugas tidak valid.');
    }

    return filePath;
  }

  private getImageContentType(imagePath: string): string {
    const contentTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };

    return (
      contentTypes[extname(imagePath).toLowerCase()] ??
      'application/octet-stream'
    );
  }

  private async deleteTaskImage(imagePath: string): Promise<void> {
    if (!imagePath.startsWith('uploads/tasks/')) {
      await this.storageService.remove(imagePath, this.getTaskBucket());
      return;
    }

    const filePath = this.getLocalTaskImagePath(imagePath);
    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }
  }

  private getTaskBucket(): string {
    const bucketName = this.configService.get<string>(
      'SUPABASE_TASK_BUCKET',
    );
    if (!bucketName) {
      throw new NotFoundException(
        'Konfigurasi bucket gambar tugas belum lengkap.',
      );
    }
    return bucketName;
  }

  // 3. Membuat tugas
  async create(
    createTaskDto: CreateTaskDto,
    userId: number,
    role: UserRole,
  ) {
    const { assigneeId, supervisorIds, ...taskFields } = createTaskDto;
    if (supervisorIds !== undefined && role !== UserRole.MEMBER) {
      throw new ForbiddenException(
        'Hanya anggota yang dapat memilih penerima notifikasi tugas.',
      );
    }

    const notificationSupervisors =
      role === UserRole.MEMBER
        ? await this.resolveNotificationSupervisors(supervisorIds)
        : [];
    let task: Task;

    if (role === UserRole.SUPERVISOR) {
      if (!assigneeId) {
        throw new BadRequestException('Pilih anggota untuk tugas ini.');
      }

      const assignee = await this.usersService.findById(assigneeId);
      if (!assignee || assignee.role !== UserRole.MEMBER) {
        throw new BadRequestException('Anggota yang dipilih tidak valid.');
      }

      const supervisor = await this.usersService.findById(userId);
      if (!supervisor) {
        throw new NotFoundException('Atasan tidak ditemukan.');
      }

      task = this.taskRepository.create({
        ...taskFields,
        userId: assignee.id,
        supervisorId: userId,
        supervisorEmail: taskFields.supervisorEmail ?? supervisor.email,
        notificationSupervisors,
      });
    } else {
      if (assigneeId !== undefined) {
        throw new ForbiddenException(
          'Hanya atasan yang dapat menugaskan anggota lain.',
        );
      }

      task = this.taskRepository.create({
        ...taskFields,
        userId,
        supervisorId: null,
        notificationSupervisors,
      });
    }

    return this.taskRepository.save(task);
  }

  // 4. Mengubah tugas
  async update(
    id: number,
    updateTaskDto: UpdateTaskDto,
    userId: number,
    role: UserRole,
  ) {
    const task = await this.findOne(id, userId, role);

    const { assigneeId, supervisorIds, ...taskFields } = updateTaskDto;
    if (supervisorIds !== undefined) {
      if (role !== UserRole.MEMBER) {
        throw new ForbiddenException(
          'Hanya anggota yang dapat memilih penerima notifikasi tugas.',
        );
      }

      task.notificationSupervisors =
        await this.resolveNotificationSupervisors(supervisorIds);
    }

    if (assigneeId !== undefined) {
      if (role !== UserRole.SUPERVISOR) {
        throw new ForbiddenException(
          'Hanya atasan yang dapat mengubah anggota yang ditugaskan.',
        );
      }

      const assignee = await this.usersService.findById(assigneeId);
      if (!assignee || assignee.role !== UserRole.MEMBER) {
        throw new BadRequestException('Anggota yang dipilih tidak valid.');
      }

      task.userId = assignee.id;
    }

    Object.assign(task, taskFields);

    return this.taskRepository.save(task);
  }

  private async resolveNotificationSupervisors(
    supervisorIds?: number[],
  ): Promise<User[]> {
    if (!supervisorIds?.length) {
      return [];
    }

    const supervisors = await Promise.all(
      supervisorIds.map((supervisorId) =>
        this.usersService.findById(supervisorId),
      ),
    );
    if (
      supervisors.some(
        (supervisor) =>
          !supervisor || supervisor.role !== UserRole.SUPERVISOR,
      )
    ) {
      throw new BadRequestException(
        'Satu atau beberapa akun Supervisor yang dipilih tidak valid.',
      );
    }

    return supervisors.filter((supervisor): supervisor is User => !!supervisor);
  }

  // 5. Menyelesaikan tugas
  async complete(
    id: number,
    userId: number,
    role: UserRole,
  ) {
    if (role === UserRole.SUPERVISOR) {
      throw new ForbiddenException('Atasan tidak dapat menyelesaikan tugas anggota.');
    }

    const task = await this.findOne(id, userId, role, true);
    const shouldNotifySupervisor =
      role === UserRole.MEMBER &&
      task.status !== TaskStatus.COMPLETED &&
      Boolean(
        task.supervisorEmail || task.notificationSupervisors?.length,
      );
    let employeeEmail: string | null = null;

    if (shouldNotifySupervisor) {
      const employee = await this.usersService.findById(userId);
      if (!employee?.email) {
        throw new NotFoundException('Email anggota tidak ditemukan.');
      }
      employeeEmail = employee.email;
    }

    task.status = TaskStatus.COMPLETED;
    task.completedAt = new Date();

    const completedTask = await this.taskRepository.save(task);

    if (
      employeeEmail &&
      (task.supervisorEmail || task.notificationSupervisors?.length)
    ) {
      try {
        await this.taskNotificationService.sendTaskCompletedNotification(
          completedTask,
          employeeEmail,
        );
      } catch (error) {
        this.logger.error(
          `Gagal mengirim notifikasi penyelesaian tugas #${task.id}.`,
          error instanceof Error ? error.stack : undefined,
        );
        throw new ServiceUnavailableException(
          'Tugas berhasil diselesaikan, tetapi email notifikasi gagal dikirim. Hubungi atasan secara langsung.',
        );
      }
    }

    return completedTask;
  }

  // 6. Memulai tugas
  async start(id: number, userId: number, role: UserRole) {
    if (role === UserRole.SUPERVISOR) {
      throw new ForbiddenException('Atasan tidak dapat memulai tugas anggota.');
    }

    const task = await this.findOne(id, userId, role);

    if (task.status !== TaskStatus.PENDING) {
      throw new BadRequestException('Hanya tugas Pending yang dapat dimulai.');
    }

    task.status = TaskStatus.IN_PROGRESS;
    task.completedAt = null;
    task.startedAt = new Date();

    return this.taskRepository.save(task);
  }

  // 7. Mengembalikan tugas ke Pending
  async restore(id: number, userId: number, role: UserRole) {
    if (role === UserRole.SUPERVISOR) {
      throw new ForbiddenException('Atasan tidak dapat memulihkan tugas anggota.');
    }

    const task = await this.findOne(id, userId, role);

    task.status = TaskStatus.PENDING;
    task.completedAt = null;
    task.startedAt = null;

    return this.taskRepository.save(task);
  }

  // 8. Menghapus tugas
  async remove(id: number, userId: number, role: UserRole) {
    const task = await this.findOne(id, userId, role);

    await this.taskRepository.remove(task);
    if (task.imagePath) {
      await this.deleteTaskImage(task.imagePath);
    }

    return {
      message: 'Tugas berhasil dihapus',
    };
  }
}