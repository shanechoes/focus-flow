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
import { Repository } from 'typeorm';
import { compare, hash } from 'bcryptjs';

import { User, UserRole } from '../entities/user.entity';
import { Task, TaskPriority, TaskStatus } from '../entities/task.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { CreateManagedUserDto } from './dto/create-managed-user.dto';
import { AdminAuditService } from '../admin/admin-audit.service';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly adminAuditService: AdminAuditService,
  ) {}

  async getUserCount(): Promise<number> {
    return this.userRepository.count();
  }

  async findById(userId: number): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });
  }

  async findMembers() {
    return this.userRepository.find({
      where: { role: UserRole.MEMBER, isActive: true },
      select: { id: true, name: true, email: true },
      order: { name: 'ASC' },
    });
  }

  async findSupervisors() {
    return this.userRepository.find({
      where: { role: UserRole.SUPERVISOR, isActive: true },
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
        isActive: true,
      },
      order: { name: 'ASC' },
    });
  }

  async createManagedUser(
    createManagedUserDto: CreateManagedUserDto,
    actorId: number,
  ) {
    const name = createManagedUserDto.name.trim();
    const email = createManagedUserDto.email.trim();

    if (!name) {
      throw new BadRequestException('Nama tidak boleh kosong.');
    }

    const password = await hash(createManagedUserDto.password, 10);
    const savedUser = await this.userRepository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(User);
        const existingUser = await repository.findOne({ where: { email } });

        if (existingUser) {
          throw new ConflictException('Email sudah terdaftar.');
        }

        const user = repository.create({
          name,
          email,
          password,
          role: createManagedUserDto.role,
          isActive: true,
        });
        const createdUser = await repository.save(user);
        await this.adminAuditService.record(
          {
            actorUserId: actorId,
            action: 'user.created',
            targetType: 'user',
            targetId: createdUser.id,
            details: { email: createdUser.email, role: createdUser.role },
          },
          manager,
        );

        return createdUser;
      },
    );
    const { password: _, ...userWithoutPassword } = savedUser;

    return {
      message: 'Akun berhasil dibuat.',
      user: userWithoutPassword,
    };
  }

  async updateRole(userId: number, role: UserRole, actorId: number) {
    return this.userRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(User);
      const user = await repository.findOne({ where: { id: userId } });

      if (!user) {
        throw new NotFoundException('Pengguna tidak ditemukan.');
      }

      const previousRole = user.role;

      if (
        user.id === actorId &&
        user.role === UserRole.ADMIN &&
        role !== UserRole.ADMIN &&
        (await repository.count({
          where: { role: UserRole.ADMIN, isActive: true },
        })) <= 1
      ) {
        throw new BadRequestException(
          'Admin terakhir tidak dapat mengubah role dirinya sendiri.',
        );
      }

      user.role = role;
      const updatedUser = await repository.save(user);
      await this.adminAuditService.record(
        {
          actorUserId: actorId,
          action: 'user.role_changed',
          targetType: 'user',
          targetId: updatedUser.id,
          details: { previousRole, role: updatedUser.role },
        },
        manager,
      );

      return {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
      };
    });
  }

  async updateActiveStatus(
    userId: number,
    isActive: boolean,
    actorId: number,
  ) {
    return this.userRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(User);
      const user = await repository.findOne({ where: { id: userId } });

      if (!user) {
        throw new NotFoundException('Pengguna tidak ditemukan.');
      }

      if (user.isActive === isActive) {
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
        };
      }

      if (!isActive && user.id === actorId) {
        throw new BadRequestException(
          'Admin tidak dapat menonaktifkan akunnya sendiri.',
        );
      }

      if (
        !isActive &&
        user.role === UserRole.ADMIN &&
        (await repository.count({
          where: { role: UserRole.ADMIN, isActive: true },
        })) <= 1
      ) {
        throw new BadRequestException(
          'Admin aktif terakhir tidak dapat dinonaktifkan.',
        );
      }

      user.isActive = isActive;
      const updatedUser = await repository.save(user);
      await this.adminAuditService.record(
        {
          actorUserId: actorId,
          action: isActive ? 'user.activated' : 'user.deactivated',
          targetType: 'user',
          targetId: updatedUser.id,
          details: { email: updatedUser.email },
        },
        manager,
      );

      return {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        isActive: updatedUser.isActive,
      };
    });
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
        isActive: true,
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
