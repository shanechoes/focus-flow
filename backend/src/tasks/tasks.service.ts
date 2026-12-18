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
import { GetAdminTasksQueryDto } from './dto/get-admin-tasks-query.dto';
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
    personalOnly = false,
  ) {
    const query = this.taskRepository.createQueryBuilder('task');
    if (personalOnly) {
      query.where(
        'task.user_id = :userId AND task.supervisor_id IS NULL',
        { userId },
      );
    } else if (role === UserRole.SUPERVISOR) {
      query.where(
        '(task.supervisor_id = :userId OR notificationSupervisor.id = :userId)',
        { userId },
      );
    } else {
      query
        .innerJoin('task.assignees', 'assignedMember')
        .where('assignedMember.id = :userId', { userId });
    }

    query
      .leftJoin('task.notificationSupervisors', 'notificationSupervisor')
      .addSelect([
        'notificationSupervisor.id',
        'notificationSupervisor.name',
        'notificationSupervisor.email',
      ]);

    if (role === UserRole.SUPERVISOR && !personalOnly) {
      query
        .leftJoin('task.supervisor', 'supervisor')
        .addSelect([
          'supervisor.id',
          'supervisor.name',
          'supervisor.email',
        ]);
    }

    if (role === UserRole.SUPERVISOR) {
      query
        .leftJoin('task.user', 'assignee')
        .addSelect(['assignee.id', 'assignee.name', 'assignee.email']);
      if (!personalOnly) {
        query
          .leftJoin('task.assignees', 'taskAssignee')
          .addSelect([
            'taskAssignee.id',
            'taskAssignee.name',
            'taskAssignee.email',
          ]);
      }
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

    let assigneeProgressRows: Array<{
      taskId: number | string;
      memberId: number | string;
      memberName: string;
      status: TaskStatus;
      startedAt: Date | string | null;
      completedAt: Date | string | null;
    }> = [];

    if (typeof this.taskRepository.query === 'function') {
      const taskIds = tasks.map((task) => task.id);
      assigneeProgressRows = await this.taskRepository.query(
        `SELECT ta.task_id AS taskId, ta.member_id AS memberId,
                u.name AS memberName, ta.status AS status,
                ta.started_at AS startedAt, ta.completed_at AS completedAt
         FROM task_assignees ta
         INNER JOIN users u ON u.id = ta.member_id
         WHERE ta.task_id IN (${taskIds.map(() => '?').join(',')})`,
        taskIds,
      );
    }

    const progressByTask = new Map<
      number,
      Array<{
        memberId: number;
        memberName: string;
        status: TaskStatus;
        startedAt: Date | string | null;
        completedAt: Date | string | null;
      }>
    >();
    for (const row of assigneeProgressRows) {
      const taskId = Number(row.taskId);
      const progress = progressByTask.get(taskId) ?? [];
      progress.push({
        memberId: Number(row.memberId),
        memberName: row.memberName,
        status: row.status,
        startedAt: row.startedAt,
        completedAt: row.completedAt,
      });
      progressByTask.set(taskId, progress);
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
      assigneeProgress: progressByTask.get(task.id) ?? [],
    }));
  }

  async findPersonal(
    userId: number,
    role: UserRole,
    filters: GetTasksQueryDto,
  ) {
    if (role !== UserRole.SUPERVISOR) {
      throw new ForbiddenException(
        'Hanya Supervisor yang dapat melihat tugas pribadi.',
      );
    }

    return this.findAll(userId, role, filters, true);
  }

  async findAllForAdmin(filters: GetAdminTasksQueryDto) {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 25;
    const query = this.taskRepository
      .createQueryBuilder('task')
      .leftJoin('task.user', 'assignee')
      .addSelect(['assignee.id', 'assignee.name', 'assignee.email'])
      .leftJoin('task.assignees', 'taskAssignee')
      .addSelect([
        'taskAssignee.id',
        'taskAssignee.name',
        'taskAssignee.email',
      ])
      .leftJoin('task.supervisor', 'supervisor')
      .addSelect(['supervisor.id', 'supervisor.name', 'supervisor.email']);

    if (filters.status) {
      query.andWhere('task.status = :status', { status: filters.status });
    }

    if (filters.priority) {
      query.andWhere('task.priority = :priority', {
        priority: filters.priority,
      });
    }

    if (filters.userId) {
      query.andWhere(
        '(taskAssignee.id = :userId OR (task.user_id = :userId AND task.supervisor_id IS NULL))',
        { userId: filters.userId },
      );
    }

    if (filters.overdue === 'true') {
      query
        .andWhere('task.deadline IS NOT NULL')
        .andWhere('task.deadline < CURRENT_TIMESTAMP')
        .andWhere('task.status != :completed', {
          completed: TaskStatus.COMPLETED,
        });
    }

    const [data, total] = await query
      .orderBy('task.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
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
              { id, notificationSupervisors: { id: userId } },
              { id, userId, supervisorId: IsNull() },
            ]
          : { id, assignees: { id: userId } },
      relations: includeNotificationSupervisors
        ? { notificationSupervisors: true }
        : role === UserRole.SUPERVISOR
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
    const {
      assigneeId,
      assigneeIds,
      supervisorIds,
      ...taskFields
    } = createTaskDto;
    if (
      supervisorIds !== undefined &&
      role !== UserRole.MEMBER &&
      role !== UserRole.SUPERVISOR
    ) {
      throw new ForbiddenException(
        'Hanya anggota dan supervisor yang dapat memilih supervisor kolaborator.',
      );
    }

    const notificationSupervisors =
      role === UserRole.MEMBER || role === UserRole.SUPERVISOR
        ? await this.resolveNotificationSupervisors(supervisorIds)
        : [];
    let task: Task;

    if (role === UserRole.SUPERVISOR) {
      const assignees = await this.resolveTaskAssignees(
        this.getRequestedAssigneeIds(assigneeId, assigneeIds),
      );

      const supervisor = await this.usersService.findById(userId);
      if (!supervisor) {
        throw new NotFoundException('Atasan tidak ditemukan.');
      }

      task = this.taskRepository.create({
        ...taskFields,
        userId: assignees[0].id,
        supervisorId: userId,
        supervisorEmail: taskFields.supervisorEmail ?? supervisor.email,
        notificationSupervisors,
        assignees,
      });
    } else {
      if (assigneeId !== undefined || assigneeIds !== undefined) {
        throw new ForbiddenException(
          'Hanya atasan yang dapat menugaskan anggota lain.',
        );
      }

      task = this.taskRepository.create({
        ...taskFields,
        userId,
        supervisorId: null,
        notificationSupervisors,
        assignees: role === UserRole.MEMBER ? [{ id: userId }] : [],
      });
    }

    return this.taskRepository.save(task);
  }

  async createPersonal(
    createTaskDto: CreateTaskDto,
    userId: number,
    role: UserRole,
  ) {
    if (role !== UserRole.SUPERVISOR) {
      throw new ForbiddenException(
        'Hanya Supervisor yang dapat membuat tugas pribadi.',
      );
    }

    const {
      assigneeId,
      assigneeIds,
      supervisorIds,
      supervisorEmail,
      ...taskFields
    } = createTaskDto;
    if (
      assigneeId !== undefined ||
      assigneeIds !== undefined ||
      supervisorIds !== undefined ||
      supervisorEmail !== undefined
    ) {
      throw new BadRequestException(
        'Tugas pribadi tidak dapat ditugaskan kepada anggota.',
      );
    }

    const task = this.taskRepository.create({
      ...taskFields,
      userId,
      supervisorId: null,
      supervisorEmail: null,
      notificationSupervisors: [],
      assignees: [],
    });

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

    if (
      role === UserRole.SUPERVISOR &&
      task.supervisorId !== null &&
      task.supervisorId !== userId
    ) {
      throw new ForbiddenException(
        'Supervisor kolaborator hanya dapat memantau tugas ini.',
      );
    }

    const {
      assigneeId,
      assigneeIds,
      supervisorIds,
      ...taskFields
    } = updateTaskDto;
    if (supervisorIds !== undefined) {
      if (role !== UserRole.MEMBER && role !== UserRole.SUPERVISOR) {
        throw new ForbiddenException(
          'Hanya anggota dan supervisor yang dapat memilih supervisor kolaborator.',
        );
      }

      task.notificationSupervisors =
        await this.resolveNotificationSupervisors(supervisorIds);
    }

    if (assigneeId !== undefined || assigneeIds !== undefined) {
      if (role !== UserRole.SUPERVISOR) {
        throw new ForbiddenException(
          'Hanya atasan yang dapat mengubah anggota yang ditugaskan.',
        );
      }

      if (this.isPersonalTask(task, userId)) {
        throw new BadRequestException(
          'Tugas pribadi tidak dapat ditugaskan kepada anggota.',
        );
      }

      const assignees = await this.resolveTaskAssignees(
        this.getRequestedAssigneeIds(assigneeId, assigneeIds),
      );
      task.userId = assignees[0].id;
      task.assignees = assignees;
    }

    Object.assign(task, taskFields);

    return this.taskRepository.save(task);
  }

  private getRequestedAssigneeIds(
    assigneeId?: number,
    assigneeIds?: number[],
  ): number[] {
    if (assigneeId !== undefined && assigneeIds !== undefined) {
      throw new BadRequestException(
        'Gunakan satu format pilihan anggota untuk tugas ini.',
      );
    }

    const ids = assigneeIds ?? (assigneeId === undefined ? [] : [assigneeId]);
    if (ids.length === 0) {
      throw new BadRequestException('Pilih setidaknya satu anggota.');
    }

    return ids;
  }

  private async resolveTaskAssignees(memberIds: number[]): Promise<User[]> {
    const members = await Promise.all(
      memberIds.map((memberId) => this.usersService.findById(memberId)),
    );
    if (
      members.some(
        (member) =>
          !member ||
          !member.isActive ||
          member.role !== UserRole.MEMBER,
      )
    ) {
      throw new BadRequestException('Satu atau beberapa anggota tidak valid.');
    }

    return members.filter((member): member is User => !!member);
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
          !supervisor ||
          !supervisor.isActive ||
          supervisor.role !== UserRole.SUPERVISOR,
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
    if (role === UserRole.SUPERVISOR && !this.isPersonalTask(task, userId)) {
      throw new ForbiddenException('Atasan tidak dapat menyelesaikan tugas anggota.');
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

    if (role === UserRole.MEMBER) {
      await this.updateAssigneeProgress(
        task.id,
        userId,
        TaskStatus.COMPLETED,
      );
      if (typeof this.taskRepository.query === 'function') {
        task.status = await this.getAggregatedTaskStatus(task.id);
      }
      task.completedAt =
        task.status === TaskStatus.COMPLETED ? new Date() : null;
    }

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
    if (role === UserRole.SUPERVISOR && !this.isPersonalTask(task, userId)) {
      throw new ForbiddenException('Atasan tidak dapat memulai tugas anggota.');
    }

    if (task.status !== TaskStatus.PENDING) {
      throw new BadRequestException('Hanya tugas Pending yang dapat dimulai.');
    }

    if (role === UserRole.MEMBER) {
      await this.updateAssigneeProgress(
        task.id,
        userId,
        TaskStatus.IN_PROGRESS,
      );
    }

    task.status = TaskStatus.IN_PROGRESS;
    task.completedAt = null;
    task.startedAt = new Date();

    return this.taskRepository.save(task);
  }

  // 7. Mengembalikan tugas ke Pending
  async restore(id: number, userId: number, role: UserRole) {
    const task = await this.findOne(id, userId, role);
    if (role === UserRole.SUPERVISOR && !this.isPersonalTask(task, userId)) {
      throw new ForbiddenException('Atasan tidak dapat memulihkan tugas anggota.');
    }

    if (role === UserRole.MEMBER) {
      await this.updateAssigneeProgress(
        task.id,
        userId,
        TaskStatus.PENDING,
      );
      task.status = await this.getAggregatedTaskStatus(task.id);
    } else {
      task.status = TaskStatus.PENDING;
    }
    task.completedAt = null;
    task.startedAt = null;

    return this.taskRepository.save(task);
  }

  // 8. Menghapus tugas
  async remove(id: number, userId: number, role: UserRole) {
    const task = await this.findOne(id, userId, role);

    if (
      role === UserRole.SUPERVISOR &&
      task.supervisorId !== null &&
      task.supervisorId !== userId
    ) {
      throw new ForbiddenException(
        'Supervisor kolaborator hanya dapat memantau tugas ini.',
      );
    }

    await this.taskRepository.remove(task);
    if (task.imagePath) {
      this.removeTaskImageFile(task.imagePath);
    }

    return {
      message: 'Tugas berhasil dihapus',
    };
  }

  private async updateAssigneeProgress(
    taskId: number,
    memberId: number,
    status: TaskStatus,
  ) {
    if (typeof this.taskRepository.query !== 'function') return;

    if (status === TaskStatus.IN_PROGRESS) {
      await this.taskRepository.query(
        `UPDATE task_assignees
         SET status = 'In Progress', started_at = COALESCE(started_at, NOW()),
             completed_at = NULL
         WHERE task_id = ? AND member_id = ?`,
        [taskId, memberId],
      );
      return;
    }

    if (status === TaskStatus.COMPLETED) {
      await this.taskRepository.query(
        `UPDATE task_assignees
         SET status = 'Completed', completed_at = NOW()
         WHERE task_id = ? AND member_id = ?`,
        [taskId, memberId],
      );
      return;
    }

    await this.taskRepository.query(
      `UPDATE task_assignees
       SET status = 'Pending', started_at = NULL, completed_at = NULL
       WHERE task_id = ? AND member_id = ?`,
      [taskId, memberId],
    );
  }

  private async getAggregatedTaskStatus(
    taskId: number,
  ): Promise<TaskStatus> {
    if (typeof this.taskRepository.query !== 'function') {
      return TaskStatus.PENDING;
    }

    const rows = await this.taskRepository.query(
      `SELECT COUNT(*) AS total,
              SUM(status = 'Completed') AS completed,
              SUM(status = 'In Progress') AS inProgress
       FROM task_assignees
       WHERE task_id = ?`,
      [taskId],
    );
    const aggregate = rows?.[0];
    const total = Number(aggregate?.total ?? 0);
    const completed = Number(aggregate?.completed ?? 0);
    const inProgress = Number(aggregate?.inProgress ?? 0);

    if (total > 0 && completed === total) return TaskStatus.COMPLETED;
    if (inProgress > 0 || completed > 0) return TaskStatus.IN_PROGRESS;
    return TaskStatus.PENDING;
  }

  private isPersonalTask(task: Task, userId: number) {
    return task.userId === userId && task.supervisorId === null;
  }
}