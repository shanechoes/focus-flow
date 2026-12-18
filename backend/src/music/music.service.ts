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
import { ConfigService } from '@nestjs/config';

@Injectable()
export class MusicService {
  constructor(
    @InjectRepository(Music)
    private readonly musicRepository: Repository<Music>,
    private readonly configService: ConfigService,
  ) {}


  // Mencari musik dari YouTube
  async searchYouTube(query: string) {
    const keyword = query?.trim();

    if (!keyword || keyword.length < 2) {
      throw new BadRequestException(
        'Masukkan kata kunci minimal 2 karakter.',
      );
    }

    const apiKey = this.configService.get<string>(
      'YOUTUBE_API_KEY',
    );

    if (!apiKey) {
      throw new BadRequestException(
        'YouTube API Key belum dikonfigurasi.',
      );
    }

    const params = new URLSearchParams({
      part: 'snippet',
      q: keyword,
      type: 'video',
      maxResults: '10',
      videoEmbeddable: 'true',
      key: apiKey,
    });

    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);

      if (response.status === 403) {
        throw new BadRequestException(
          'Kuota YouTube API habis atau akses API ditolak.',
        );
      }

      throw new BadRequestException(
        errorData?.error?.message ||
          'Gagal mengambil hasil pencarian YouTube.',
      );
    }

    const data = await response.json();

    return {
      items: (data.items ?? []).map((item: any) => ({
        videoId: item.id.videoId,
        title: item.snippet.title,
        channelTitle: item.snippet.channelTitle,
        thumbnail:
          item.snippet.thumbnails?.medium?.url ??
          item.snippet.thumbnails?.default?.url,
        publishedAt: item.snippet.publishedAt,
      })),
    };
  }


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
