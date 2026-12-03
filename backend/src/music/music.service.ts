import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  existsSync,
  unlinkSync,
} from 'fs';
import { extname, join, resolve } from 'path';

import { Music, MusicType } from '../entities/music.entity';

@Injectable()
export class MusicService {
  constructor(
    @InjectRepository(Music)
    private readonly musicRepository: Repository<Music>,
  ) {}

  // Menampilkan musik bawaan
  async getDefaultMusic() {
    return this.musicRepository.find({
      where: {
        musicType: MusicType.DEFAULT,
      },
      order: {
        createdAt: 'ASC',
      },
    });
  }

  // Menampilkan musik milik pengguna
  async getMyMusic(userId: number) {
    return this.musicRepository.find({
      where: {
        userId,
        musicType: MusicType.UPLOADED,
      },
      order: {
        createdAt: 'DESC',
      },
    });
  }

  // Mengunggah musik
  async uploadMusic(
    userId: number,
    file: Express.Multer.File,
    title?: string,
  ) {
    if (!file) {
      throw new BadRequestException(
        'File musik wajib diunggah.',
      );
    }

    const music = this.musicRepository.create({
      userId,
      title:
        title?.trim() ||
        file.originalname.replace(/\.[^/.]+$/, ''),
      artist: null,
      filePath: `uploads/music/${file.filename}`,
      musicType: MusicType.UPLOADED,
    });

    try {
      return await this.musicRepository.save(music);
    } catch (error) {
      if (existsSync(file.path)) {
        unlinkSync(file.path);
      }

      throw error;
    }
  }

  // Menghapus musik milik pengguna
  async deleteMusic(userId: number, id: number) {
    const music = await this.musicRepository.findOne({
      where: {
        id,
        userId,
        musicType: MusicType.UPLOADED,
      },
    });

    if (!music) {
      throw new NotFoundException(
        'Musik tidak ditemukan.',
      );
    }

    const uploadDirectory = resolve(
      process.cwd(),
      'uploads/music',
    );

    const filePath = resolve(
      process.cwd(),
      music.filePath,
    );

    if (!filePath.startsWith(uploadDirectory + '\\') &&
        !filePath.startsWith(uploadDirectory + '/')) {
      throw new ForbiddenException(
        'Lokasi file tidak valid.',
      );
    }

    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }

    await this.musicRepository.remove(music);

    return {
      message: 'Musik berhasil dihapus.',
    };
  }

  // Mengambil file audio untuk diputar
  async getMusicFile(userId: number, id: number) {
    const music = await this.musicRepository.findOne({
      where: { id },
    });

    if (!music) {
      throw new NotFoundException(
        'Musik tidak ditemukan.',
      );
    }

    if (
      music.musicType === MusicType.UPLOADED &&
      music.userId !== userId
    ) {
      throw new ForbiddenException(
        'Kamu tidak memiliki akses ke musik ini.',
      );
    }

    const filePath = resolve(
      process.cwd(),
      music.filePath,
    );

    if (!existsSync(filePath)) {
      throw new NotFoundException(
        'File audio tidak ditemukan.',
      );
    }

    const extension = extname(filePath).toLowerCase();

    const contentTypes: Record<string, string> = {
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.ogg': 'audio/ogg',
    };

    return {
      filePath,
      contentType:
        contentTypes[extension] ?? 'application/octet-stream',
    };
  }
}
