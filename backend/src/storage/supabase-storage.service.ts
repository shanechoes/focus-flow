import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseStorageService {
  private readonly logger = new Logger(SupabaseStorageService.name);
  private client: SupabaseClient | null = null;

  constructor(private readonly configService: ConfigService) {}

  logConfiguration(): void {
    const url = this.configService.get<string>('SUPABASE_URL');
    const secretKey = this.configService.get<string>('SUPABASE_SECRET_KEY');
    const buckets = [
      this.configService.get<string>('SUPABASE_PROFILE_BUCKET'),
      this.configService.get<string>('SUPABASE_TASK_BUCKET'),
      this.configService.get<string>('SUPABASE_MUSIC_BUCKET'),
    ];

    this.logger.log(
      `Supabase Storage configured: url=${url ? 'set' : 'missing'}, ` +
        `secret=${secretKey ? 'set' : 'missing'}, ` +
        `buckets=${buckets.every(Boolean) ? 'set' : 'missing'}`,
    );
  }

  async upload(
    key: string,
    file: Express.Multer.File,
    bucketName: string,
  ): Promise<void> {
    this.validateKey(key);
    const { error } = await this.getBucket(bucketName).upload(key, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

    if (error) {
      this.handleStorageError(error, 'upload');
    }
  }

  async download(key: string, bucketName: string): Promise<Buffer> {
    this.validateKey(key);
    const { data, error } = await this.getBucket(bucketName).download(key);

    if (error) {
      this.handleStorageError(error, 'download');
    }

    if (!data) {
      throw new NotFoundException('File tidak ditemukan di Supabase Storage.');
    }

    return Buffer.from(await data.arrayBuffer());
  }

  async remove(key: string, bucketName: string): Promise<void> {
    this.validateKey(key);
    const { error } = await this.getBucket(bucketName).remove([key]);

    if (error && error.statusCode !== '404') {
      this.handleStorageError(error, 'delete');
    }
  }

  private getBucket(bucketName: string) {
    const supabaseUrl = this.configService.get<string>('SUPABASE_URL');
    const secretKey = this.configService.get<string>('SUPABASE_SECRET_KEY');

    if (!supabaseUrl || !secretKey || !bucketName) {
      throw new ServiceUnavailableException(
        'Konfigurasi Supabase Storage belum lengkap.',
      );
    }

    if (!this.client) {
      this.client = createClient(supabaseUrl, secretKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      });
    }

    return this.client.storage.from(bucketName);
  }

  private validateKey(key: string): void {
    if (
      !key ||
      key.startsWith('/') ||
      key.includes('\\') ||
      key.split('/').some((part) => !part || part === '.' || part === '..')
    ) {
      throw new NotFoundException('Lokasi file tidak valid.');
    }
  }

  private handleStorageError(
    error: { message: string; statusCode?: string | null },
    operation: string,
  ): never {
    this.logger.error(
      `Supabase Storage ${operation} gagal: ${error.message}`,
    );

    if (operation === 'download' && error.statusCode === '404') {
      throw new NotFoundException('File tidak ditemukan di Supabase Storage.');
    }

    throw new ServiceUnavailableException(
      'Supabase Storage sedang tidak dapat diakses.',
    );
  }
}
