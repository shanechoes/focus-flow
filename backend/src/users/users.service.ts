import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import {
  existsSync,
  unlinkSync,
} from 'fs';

import { resolve } from 'path';

import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { compare, hash } from 'bcryptjs';

import { User, UserRole } from '../entities/user.entity';
import { Task, TaskPriority, TaskStatus } from '../entities/task.entity';
import { SupervisorTeam } from '../entities/supervisor-team.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { CreateAdminUserDto } from './dto/create-admin-user.dto';
import { ManageSupervisorTeamDto } from './dto/manage-supervisor-team.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(SupervisorTeam)
    private readonly teamRepository: Repository<SupervisorTeam>,
  ) {}

  async getUserCount(): Promise<number> {
    return this.userRepository.count();
  }

  async findById(userId: number): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true },
    });
  }

  async findMembers(supervisorId: number) {
    return this.userRepository.find({
      where: {
        role: UserRole.MEMBER,
        team: { supervisorId },
      },
      select: { id: true, name: true, email: true },
      order: { name: 'ASC' },
    });
  }

  async findSupervisors() {
    return this.userRepository.find({
      where: { role: UserRole.SUPERVISOR },
      select: { id: true, name: true, email: true },
      order: { name: 'ASC' },
    });
  }

  async listUsers() {
    return this.userRepository.find({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        profilePhoto: true,
        createdAt: true,
        teamId: true,
      },
      order: { name: 'ASC' },
    });
  }

  async recordSuccessfulLogin(userId: number): Promise<void> {
    await this.userRepository.update(userId, { lastLoginAt: new Date() });
  }

  async listSupervisorTeams() {
    return this.teamRepository.find({
      relations: { supervisor: true, members: true },
      order: { name: 'ASC' },
    });
  }

  async createSupervisorTeam(dto: ManageSupervisorTeamDto) {
    const name = dto.name.trim();
    this.validateTeamName(name);

    return this.userRepository.manager.transaction(async (manager) => {
      const users = manager.getRepository(User);
      const teams = manager.getRepository(SupervisorTeam);
      await this.validateSupervisor(users, dto.supervisorId);
      await this.validateTeamMembers(users, dto.memberIds);
      await this.ensureUniqueTeamName(teams, name);

      const team = await teams.save(teams.create({
        name,
        supervisorId: dto.supervisorId,
      }));

      if (dto.memberIds.length > 0) {
        await users.update({ id: In(dto.memberIds) }, { teamId: team.id });
      }

      return teams.findOne({
        where: { id: team.id },
        relations: { supervisor: true, members: true },
      });
    });
  }

  async updateSupervisorTeam(id: number, dto: ManageSupervisorTeamDto) {
    const name = dto.name.trim();
    this.validateTeamName(name);

    return this.userRepository.manager.transaction(async (manager) => {
      const users = manager.getRepository(User);
      const teams = manager.getRepository(SupervisorTeam);
      const team = await teams.findOne({ where: { id } });

      if (!team) {
        throw new NotFoundException('Tim tidak ditemukan.');
      }

      await this.validateSupervisor(users, dto.supervisorId);
      await this.validateTeamMembers(users, dto.memberIds);
      await this.ensureUniqueTeamName(teams, name, id);

      team.name = name;
      team.supervisorId = dto.supervisorId;
      await teams.save(team);

      await users.update({ teamId: id }, { teamId: null });
      if (dto.memberIds.length > 0) {
        await users.update({ id: In(dto.memberIds) }, { teamId: id });
      }

      return teams.findOne({
        where: { id },
        relations: { supervisor: true, members: true },
      });
    });
  }

  async deleteSupervisorTeam(id: number) {
    const result = await this.teamRepository.delete(id);

    if (!result.affected) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    return { message: 'Tim berhasil dihapus.' };
  }

  private validateTeamName(name: string) {
    if (!name || name.length > 100) {
      throw new BadRequestException('Nama tim wajib diisi (maksimal 100 karakter).');
    }
  }

  private async validateSupervisor(
    users: Repository<User>,
    supervisorId: number,
  ) {
    const supervisor = await users.findOne({
      where: { id: supervisorId, role: UserRole.SUPERVISOR },
      select: { id: true },
    });

    if (!supervisor) {
      throw new BadRequestException('Supervisor yang dipilih tidak valid.');
    }
  }

  private async validateTeamMembers(users: Repository<User>, memberIds: number[]) {
    if (new Set(memberIds).size !== memberIds.length) {
      throw new BadRequestException('Anggota tim tidak boleh duplikat.');
    }

    if (memberIds.length === 0) return;

    const members = await users.find({
      where: { id: In(memberIds) },
      select: { id: true, role: true },
    });

    if (
      members.length !== memberIds.length ||
      members.some((member) => member.role !== UserRole.MEMBER)
    ) {
      throw new BadRequestException('Semua anggota tim harus merupakan Member yang valid.');
    }
  }

  private async ensureUniqueTeamName(
    teams: Repository<SupervisorTeam>,
    name: string,
    exceptId?: number,
  ) {
    const existingTeam = await teams.findOne({ where: { name } });

    if (existingTeam && existingTeam.id !== exceptId) {
      throw new ConflictException('Nama tim sudah digunakan.');
    }
  }

  async createAdminUser(createAdminUserDto: CreateAdminUserDto) {
    const { name, email, password, role = UserRole.MEMBER } = createAdminUserDto;
    const normalizedName = name.trim();
    const normalizedEmail = email.trim();

    if (!normalizedName) {
      throw new BadRequestException('Nama tidak boleh kosong.');
    }

    const existingUser = await this.userRepository.findOne({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('Email sudah terdaftar');
    }

    const user = this.userRepository.create({
      name: normalizedName,
      email: normalizedEmail,
      password: await hash(password, 10),
      role,
    });
    const savedUser = await this.userRepository.save(user);

    return {
      id: savedUser.id,
      name: savedUser.name,
      email: savedUser.email,
      role: savedUser.role,
    };
  }

  async updateRole(userId: number, role: UserRole, actorId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    if (
      user.id === actorId &&
      user.role === UserRole.ADMIN &&
      role !== UserRole.ADMIN &&
      (await this.userRepository.count({ where: { role: UserRole.ADMIN } })) <= 1
    ) {
      throw new BadRequestException(
        'Admin terakhir tidak dapat mengubah role dirinya sendiri.',
      );
    }

    if (
      user.role === UserRole.SUPERVISOR &&
      role !== UserRole.SUPERVISOR &&
      (await this.teamRepository.count({ where: { supervisorId: userId } })) > 0
    ) {
      throw new BadRequestException(
        'Supervisor yang masih memimpin tim tidak dapat mengubah role.',
      );
    }

    if (role !== UserRole.MEMBER) {
      user.teamId = null;
    }

    user.role = role;
    const updatedUser = await this.userRepository.save(user);

    return {
      id: updatedUser.id,
      name: updatedUser.name,
      email: updatedUser.email,
      role: updatedUser.role,
    };
  }

  // Mendaftarkan pengguna baru
  async register(createUserDto: CreateUserDto) {
    const { name, email, password } = createUserDto;
    const guestTasks = createUserDto.guestTasks ?? [];
    const hashedPassword = await hash(password, 10);

    const savedUser = await this.userRepository.manager.transaction(
      async (manager) => {
        const userRepository = manager.getRepository(User);
        const taskRepository = manager.getRepository(Task);
        const existingUser = await userRepository.findOne({
          where: { email },
        });

        if (existingUser) {
          throw new ConflictException('Email sudah terdaftar');
        }

        const newUser = userRepository.create({
          name,
          email,
          password: hashedPassword,
        });
        const user = await userRepository.save(newUser);

        if (guestTasks.length > 0) {
          const tasks = guestTasks.map((guestTask) => {
            const status = guestTask.status ?? TaskStatus.PENDING;

            return taskRepository.create({
              title: guestTask.title,
              description: guestTask.description ?? null,
              deadline: guestTask.deadline
                ? new Date(guestTask.deadline)
                : null,
              priority: guestTask.priority ?? TaskPriority.MEDIUM,
              status,
              completedAt:
                status === TaskStatus.COMPLETED ? new Date() : null,
              supervisorEmail: null,
              supervisorId: null,
              userId: user.id,
            });
          });

          await taskRepository.save(tasks);
        }

        return user;
      },
    );

    const { password: _, ...userWithoutPassword } = savedUser;

    return {
      message: 'Registrasi berhasil',
      user: userWithoutPassword,
    };
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        password: true,
        role: true,
      },
    });
  }

  // mengambil profil pengguna
  async getProfile(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        profilePhoto: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    return user;
  }

  async updateProfile(userId: number, name: string, email: string) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        profilePhoto: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      throw new BadRequestException('Nama tidak boleh kosong.');
    }

    const existingUser = await this.userRepository.findOne({
      where: { email: trimmedEmail },
      select: { id: true },
    });

    if (existingUser && existingUser.id !== userId) {
      throw new ConflictException('Email sudah digunakan pengguna lain.');
    }

    user.name = trimmedName;
    user.email = trimmedEmail;

    const updatedUser = await this.userRepository.save(user);

    const { password: _, ...userWithoutPassword } = updatedUser;

    return {
      message: 'Profil berhasil diperbarui.',
      user: userWithoutPassword,
    };
  }

  async updatePassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: { id: true, password: true },
    });

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    const currentPasswordValid = await compare(
      currentPassword,
      user.password,
    );

    if (!currentPasswordValid) {
      throw new BadRequestException('Password saat ini tidak sesuai.');
    }

    if (await compare(newPassword, user.password)) {
      throw new BadRequestException(
        'Password baru harus berbeda dari password saat ini.',
      );
    }

    user.password = await hash(newPassword, 10);
    await this.userRepository.save(user);

    return { message: 'Password berhasil diperbarui.' };
  }

  // Mengunggah atau mengganti foto profil
  async updateProfilePhoto(
    userId: number,
    file: Express.Multer.File,
  ) {
    if (!file) {
      throw new NotFoundException('File foto tidak ditemukan.');
    }

    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      if (existsSync(file.path)) {
        unlinkSync(file.path);
      }

      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    const oldPhoto = user.profilePhoto;

    user.profilePhoto = `uploads/profile/${file.filename}`;

    try {
      const updatedUser = await this.userRepository.save(user);

      // Hapus foto lama setelah foto baru berhasil disimpan
      if (oldPhoto) {
        const oldPath = resolve(process.cwd(), oldPhoto);
        const uploadDirectory = resolve(process.cwd(), 'uploads/profile');

        if (
          oldPath.startsWith(uploadDirectory + '\\') ||
          oldPath.startsWith(uploadDirectory + '/')
        ) {
          if (existsSync(oldPath)) {
            unlinkSync(oldPath);
          }
        }
      }

      return {
        message: 'Foto profil berhasil diperbarui.',
        profilePhoto: updatedUser.profilePhoto,
      };
    } catch (error) {
      if (existsSync(file.path)) {
        unlinkSync(file.path);
      }

      throw error;
    }
  }

  // Mengambil lokasi file foto profil
  async getProfilePhoto(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user || !user.profilePhoto) {
      throw new NotFoundException('Foto profil tidak ditemukan.');
    }

    const uploadDirectory = resolve(process.cwd(), 'uploads/profile');
    const filePath = resolve(process.cwd(), user.profilePhoto);

    if (
      !filePath.startsWith(uploadDirectory + '\\') &&
      !filePath.startsWith(uploadDirectory + '/')
    ) {
      throw new NotFoundException('Lokasi foto tidak valid.');
    }

    if (!existsSync(filePath)) {
      throw new NotFoundException('File foto tidak ditemukan.');
    }

    const extension = filePath.split('.').pop()?.toLowerCase();

    const contentTypes: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
    };

    return {
      filePath,
      contentType: contentTypes[extension ?? ''] ?? 'application/octet-stream',
    };
  }

}
