import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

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
import { UserRole } from '../entities/user.entity';
import { UsersService } from '../users/users.service';

import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { GetTasksQueryDto } from './dto/get-tasks-query.dto';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(PomodoroSession)
    private readonly sessionRepository: Repository<PomodoroSession>,
    private readonly usersService: UsersService,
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
  async findOne(id: number, userId: number, role: UserRole) {
    const task = await this.taskRepository.findOne({
      where: {
        id,
        ...(role === UserRole.SUPERVISOR
          ? { supervisorId: userId }
          : { userId }),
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
    role: UserRole,
  ) {
    const { assigneeId, ...taskFields } = createTaskDto;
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

    const { assigneeId, ...taskFields } = updateTaskDto;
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

  // 5. Menyelesaikan tugas
  async complete(
    id: number,
    userId: number,
    role: UserRole,
  ) {
    if (role === UserRole.SUPERVISOR) {
      throw new ForbiddenException('Atasan tidak dapat menyelesaikan tugas anggota.');
    }

    const task = await this.findOne(id, userId, role);
    task.status = TaskStatus.COMPLETED;
    task.completedAt = new Date();

    return this.taskRepository.save(task);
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

    return {
      message: 'Tugas berhasil dihapus',
    };
  }
}