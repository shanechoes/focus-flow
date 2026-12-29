import {
  Logger,
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { randomUUID } from 'crypto';
import {
  existsSync,
  unlinkSync,
} from 'fs';

import { extname, resolve } from 'path';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { compare, hash } from 'bcryptjs';
import { ConfigService } from '@nestjs/config';

import { User, UserRole } from '../entities/user.entity';
import { Task, TaskPriority, TaskStatus } from '../entities/task.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { SupabaseStorageService } from '../storage/supabase-storage.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly storageService: SupabaseStorageService,
    private readonly configService: ConfigService,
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

  async findMembers() {
    return this.userRepository.find({
      where: { role: UserRole.MEMBER },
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
      },
      order: { name: 'ASC' },
    });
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
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    const oldPhoto = user.profilePhoto;
    const newPhoto = `profile/${userId}/${randomUUID()}${extname(file.originalname).toLowerCase()}`;
    const bucketName = this.getProfileBucket();
    await this.storageService.upload(newPhoto, file, bucketName);
    user.profilePhoto = newPhoto;

    let updatedUser: User;
    try {
      updatedUser = await this.userRepository.save(user);
    } catch (error) {
      try {
        await this.storageService.remove(newPhoto, bucketName);
      } catch (cleanupError) {
        this.logger.error(
          'Gagal membersihkan foto profil baru dari Supabase Storage.',
          cleanupError instanceof Error ? cleanupError.stack : undefined,
        );
      }

      throw error;
    }

    if (oldPhoto) {
      try {
        await this.deleteProfilePhoto(oldPhoto);
      } catch (cleanupError) {
        this.logger.error(
          'Gagal menghapus foto profil lama dari storage.',
          cleanupError instanceof Error ? cleanupError.stack : undefined,
        );
      }
    }

    return {
      message: 'Foto profil berhasil diperbarui.',
      profilePhoto: updatedUser.profilePhoto,
    };
  }

  async getProfilePhoto(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user || !user.profilePhoto) {
      throw new NotFoundException('Foto profil tidak ditemukan.');
    }

    if (user.profilePhoto.startsWith('uploads/profile/')) {
      const filePath = this.getLocalProfilePhotoPath(user.profilePhoto);
      if (!existsSync(filePath)) {
        throw new NotFoundException('File foto tidak ditemukan.');
      }

      return {
        storage: 'local' as const,
        filePath,
        contentType: this.getProfilePhotoContentType(filePath),
      };
    }

    return {
      storage: 'supabase' as const,
      buffer: await this.storageService.download(
        user.profilePhoto,
        this.getProfileBucket(),
      ),
      contentType: this.getProfilePhotoContentType(user.profilePhoto),
    };
  }

  private getProfilePhotoContentType(filePath: string): string {
    const extension = extname(filePath).toLowerCase();
    const contentTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };

    return contentTypes[extension] ?? 'application/octet-stream';
  }

  private getLocalProfilePhotoPath(photo: string): string {
    const uploadDirectory = resolve(process.cwd(), 'uploads/profile');
    const filePath = resolve(process.cwd(), photo);

    if (
      !filePath.startsWith(uploadDirectory + '\\') &&
      !filePath.startsWith(uploadDirectory + '/')
    ) {
      throw new NotFoundException('Lokasi foto tidak valid.');
    }

    return filePath;
  }

  private async deleteProfilePhoto(photo: string): Promise<void> {
    if (!photo.startsWith('uploads/profile/')) {
      await this.storageService.remove(photo, this.getProfileBucket());
      return;
    }

    const filePath = this.getLocalProfilePhotoPath(photo);
    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }
  }

  private getProfileBucket(): string {
    const bucketName = this.configService.get<string>(
      'SUPABASE_PROFILE_BUCKET',
    );
    if (!bucketName) {
      throw new NotFoundException(
        'Konfigurasi bucket foto profil belum lengkap.',
      );
    }
    return bucketName;
  }
}
