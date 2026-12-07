import {
  Logger,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  Task,
  TaskStatus,
} from '../entities/task.entity';

import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { GetTasksQueryDto } from './dto/get-tasks-query.dto';
import {
  TaskEmailConfigurationError,
  TaskNotificationService,
} from './task-notification.service';

@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    private readonly taskNotificationService: TaskNotificationService,
  ) {}

  // 1. Mengambil daftar tugas
  async findAll(
    userId: number,
    filters: GetTasksQueryDto,
  ) {
    const query = this.taskRepository
      .createQueryBuilder('task')
      .where('task.user_id = :userId', { userId });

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

    return query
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
  }

  // 2. Mengambil detail tugas
  async findOne(id: number, userId: number) {
    const task = await this.taskRepository.findOne({
      where: {
        id,
        userId,
      },
    });

    if (!task) {
      throw new NotFoundException(
        'Tugas tidak ditemukan',
      );
    }

    return task;
  }

  // 3. Membuat tugas
  async create(
    createTaskDto: CreateTaskDto,
    userId: number,
  ) {
    const task = this.taskRepository.create({
      ...createTaskDto,
      userId,
    });

    return this.taskRepository.save(task);
  }

  // 4. Mengubah tugas
  async update(
    id: number,
    updateTaskDto: UpdateTaskDto,
    userId: number,
  ) {
    const task = await this.findOne(id, userId);

    Object.assign(task, updateTaskDto);

    return this.taskRepository.save(task);
  }

  // 5. Menyelesaikan tugas
  async complete(id: number, userId: number, employeeEmail: string) {
    const task = await this.findOne(id, userId);
    const shouldNotifySupervisor =
      task.status !== TaskStatus.COMPLETED && Boolean(task.supervisorEmail);

    task.status = TaskStatus.COMPLETED;
    task.completedAt = new Date();

    const completedTask = await this.taskRepository.save(task);
    let notification: {
      status: 'sent' | 'failed' | 'skipped';
      message?: string;
    } = { status: 'skipped' };

    if (shouldNotifySupervisor) {
      try {
        await this.taskNotificationService.sendTaskCompletedNotification(
          completedTask,
          employeeEmail,
        );
        notification = { status: 'sent' };
      } catch (error) {
        this.logger.error(
          `Task ${completedTask.id} was completed but the supervisor email could not be sent.`,
          error instanceof Error ? error.stack : undefined,
        );

        notification = {
          status: 'failed',
          message:
            error instanceof TaskEmailConfigurationError
              ? error.message
              : 'Tugas selesai, tetapi email pemberitahuan gagal dikirim. Periksa konfigurasi SMTP backend.',
        };
      }
    }

    return {
      ...completedTask,
      notification,
    };
  }

  // 6. Mengembalikan tugas ke Pending
  async restore(id: number, userId: number) {
    const task = await this.findOne(id, userId);

    task.status = TaskStatus.PENDING;
    task.completedAt = null;

    return this.taskRepository.save(task);
  }

  // 7. Menghapus tugas
  async remove(id: number, userId: number) {
    const task = await this.findOne(id, userId);

    await this.taskRepository.remove(task);

    return {
      message: 'Tugas berhasil dihapus',
    };
  }
}