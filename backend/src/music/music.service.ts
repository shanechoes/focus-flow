import {
  Logger,
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { existsSync, unlinkSync } from 'fs';
import { extname, resolve } from 'path';
import { randomUUID } from 'crypto';

import { Music, MusicType } from '../entities/music.entity';
import { ConfigService } from '@nestjs/config';
import { SupabaseStorageService } from '../storage/supabase-storage.service';

@Injectable()
export class MusicService {
  private readonly logger = new Logger(MusicService.name);

  constructor(
    @InjectRepository(Music)
    private readonly musicRepository: Repository<Music>,
    private readonly configService: ConfigService,
    private readonly storageService: SupabaseStorageService,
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

    const bucketName = this.getMusicBucket();
    const filePath = `music/${userId}/${randomUUID()}${extname(file.originalname).toLowerCase()}`;
    await this.storageService.upload(filePath, file, bucketName);

    const music = this.musicRepository.create({
      userId,
      title:
        title?.trim() ||
        file.originalname.replace(/\.[^/.]+$/, ''),
      artist: null,
      filePath,
      musicType: MusicType.UPLOADED,
    });

    try {
      return await this.musicRepository.save(music);
    } catch (error) {
      try {
        await this.storageService.remove(filePath, bucketName);
      } catch (cleanupError) {
        this.logger.error(
          'Gagal membersihkan file musik baru dari Supabase Storage.',
          cleanupError instanceof Error ? cleanupError.stack : undefined,
        );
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

    await this.musicRepository.remove(music);
    try {
      await this.deleteMusicFile(music.filePath);
    } catch (error) {
      this.logger.error(
        `Musik #${music.id} terhapus dari database, tetapi file storage gagal dihapus.`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        'Musik sudah dihapus, tetapi file storage gagal dibersihkan.',
      );
    }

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

    const contentType = this.getMusicContentType(music.filePath);
    if (music.filePath.startsWith('uploads/music/')) {
      const filePath = this.getLocalMusicPath(music.filePath);
      if (!existsSync(filePath)) {
        throw new NotFoundException('File audio tidak ditemukan.');
      }

      return { storage: 'local' as const, filePath, contentType };
    }

    return {
      storage: 'supabase' as const,
      buffer: await this.storageService.download(
        music.filePath,
        this.getMusicBucket(),
      ),
      contentType,
    };
  }

  private getMusicContentType(filePath: string): string {
    const contentTypes: Record<string, string> = {
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.ogg': 'audio/ogg',
    };

    return (
      contentTypes[extname(filePath).toLowerCase()] ??
      'application/octet-stream'
    );
  }

  private getLocalMusicPath(filePath: string): string {
    const uploadDirectory = resolve(process.cwd(), 'uploads/music');
    const fullPath = resolve(process.cwd(), filePath);

    if (
      !fullPath.startsWith(uploadDirectory + '\\') &&
      !fullPath.startsWith(uploadDirectory + '/')
    ) {
      throw new ForbiddenException('Lokasi file tidak valid.');
    }

    return fullPath;
  }

  private async deleteMusicFile(filePath: string): Promise<void> {
    if (!filePath.startsWith('uploads/music/')) {
      await this.storageService.remove(filePath, this.getMusicBucket());
      return;
    }

    const localPath = this.getLocalMusicPath(filePath);
    if (existsSync(localPath)) {
      unlinkSync(localPath);
    }
  }

  private getMusicBucket(): string {
    const bucketName = this.configService.get<string>(
      'SUPABASE_MUSIC_BUCKET',
    );
    if (!bucketName) {
      throw new NotFoundException(
        'Konfigurasi bucket musik belum lengkap.',
      );
    }
    return bucketName;
  }
}
