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

import { User } from '../entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async getUserCount(): Promise<number> {
    return this.userRepository.count();
  }

  // Mendaftarkan pengguna baru
  async register(createUserDto: CreateUserDto) {
    const { name, email, password } = createUserDto;

    // 1. Memeriksa apakah email sudah digunakan
    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('Email sudah terdaftar');
    }

    // 2. Melakukan hashing password
    const hashedPassword = await hash(password, 10);

    // 3. Membuat data pengguna
    const newUser = this.userRepository.create({
      name,
      email,
      password: hashedPassword,
    });

    // 4. Menyimpan data ke database
    const savedUser = await this.userRepository.save(newUser);

    // 5. Menghilangkan password dari respons
    const { password: _, ...userWithoutPassword } = savedUser;

    return {
      message: 'Registrasi berhasil',
      user: userWithoutPassword,
    };
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email },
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
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    return user;
  }

  async updateProfile(userId: number, name: string) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    user.name = name.trim();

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
