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

import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';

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
          ? filters.scope === 'personal'
            ? 'task.user_id = :userId AND task.supervisor_id IS NULL'
            : `(
                task.supervisor_id = :userId OR
                task.user_id IN (
                  SELECT teamMember.id
                  FROM users teamMember
                  INNER JOIN supervisor_teams assignedTeam
                    ON assignedTeam.id = teamMember.team_id
                  WHERE assignedTeam.supervisor_id = :userId
                )
              )`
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
      where:
        role === UserRole.SUPERVISOR
          ? [
              { id, supervisorId: userId },
              { id, userId, supervisorId: IsNull() },
            ]
          : { id, userId },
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

    const extension = extname(filePath).toLowerCase();
    const contentTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };

    return {
      filePath,
      contentType: contentTypes[extension] ?? 'application/octet-stream',
    };
  }

  async updateImage(
    id: number,
    userId: number,
    role: UserRole,
    file: Express.Multer.File,
  ) {
    let task: Task;
    try {
      task = await this.findOne(id, userId, role);
    } catch (error) {
      if (existsSync(file.path)) {
        unlinkSync(file.path);
      }

      throw error;
    }

    const oldImage = task.imagePath;
    task.imagePath = `uploads/tasks/${file.filename}`;

    let updatedTask: Task;
    try {
      updatedTask = await this.taskRepository.save(task);
    } catch (error) {
      if (existsSync(file.path)) {
        unlinkSync(file.path);
      }

      throw error;
    }

    if (oldImage) {
      this.removeTaskImageFile(oldImage);
    }

    return {
      message: 'Gambar tugas berhasil diperbarui.',
      imagePath: updatedTask.imagePath,
    };
  }

  private removeTaskImageFile(imagePath: string) {
    const uploadDirectory = resolve(process.cwd(), 'uploads', 'tasks');
    const filePath = resolve(process.cwd(), imagePath);

    if (
      (filePath.startsWith(uploadDirectory + '\\') ||
        filePath.startsWith(uploadDirectory + '/')) &&
      existsSync(filePath)
    ) {
      unlinkSync(filePath);
    }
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
      if (assigneeId === undefined) {
        task = this.taskRepository.create({
          ...taskFields,
          userId,
          supervisorId: null,
          supervisorEmail: null,
          notificationSupervisors: [],
        });
      } else {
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
      }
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
    const task = await this.findOne(id, userId, role, true);
    if (role === UserRole.SUPERVISOR) {
      this.assertPersonalSupervisorTask(task, userId);
    }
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
    const task = await this.findOne(id, userId, role);
    if (role === UserRole.SUPERVISOR) {
      this.assertPersonalSupervisorTask(task, userId);
    }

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
    const task = await this.findOne(id, userId, role);
    if (role === UserRole.SUPERVISOR) {
      this.assertPersonalSupervisorTask(task, userId);
    }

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
      this.removeTaskImageFile(task.imagePath);
    }

    return {
      message: 'Tugas berhasil dihapus',
    };
  }

  private assertPersonalSupervisorTask(task: Task, userId: number) {
    if (task.userId !== userId || task.supervisorId !== null) {
      throw new ForbiddenException(
        'Atasan hanya dapat mengubah status task pribadinya.',
      );
    }
  }
}