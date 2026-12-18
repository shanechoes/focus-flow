import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  ParseIntPipe,
  Req,
  Body,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
  StreamableFile,
  Res,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import type { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { mkdirSync } from 'fs';
import { extname, join } from 'path';
import { createReadStream } from 'fs';

import { MusicService } from './music.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface AuthenticatedRequest extends Request {
  user: {
    userId: number;
    email: string;
  };
}

@ApiTags('music')
@ApiBearerAuth()
@Controller('music')
@UseGuards(JwtAuthGuard)
export class MusicController {
  constructor(private readonly musicService: MusicService) {}

  @ApiOperation({
    summary: 'Melihat daftar musik bawaan',
    description: 'Endpoint GET /music/default.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat daftar musik bawaan berhasil.',
  })
  @Get('default')
  getDefaultMusic() {
    return this.musicService.getDefaultMusic();
  }

  @ApiOperation({
    summary: 'Melihat musik yang diunggah sendiri',
    description: 'Endpoint GET /music/my.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat musik yang diunggah sendiri berhasil.',
  })
  @Get('my')
  getMyMusic(@Req() req: AuthenticatedRequest) {
    return this.musicService.getMyMusic(req.user.userId);
  }

  @ApiOperation({
    summary: 'Mencari video musik di YouTube',
    description: 'Endpoint GET /music/youtube/search.',
  })
  @ApiQuery({
    name: 'q',
    description: 'Kata pencarian YouTube, minimal 2 karakter.',
    required: true,
    type: String,
    example: 'lofi study music',
    minLength: 2,
  })
  @ApiResponse({
    status: 200,
    description: 'Berhasil mengambil data dari endpoint.',
  })
  @Get('youtube/search')
  searchYouTube(@Query('q') query: string) {
    return this.musicService.searchYouTube(query);
  }

  @ApiOperation({
    summary: 'Mengunggah file musik',
    description: 'Endpoint POST /music/upload.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        title: { type: 'string', example: 'Instrumental focus' },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Berhasil menjalankan operasi endpoint.',
  })
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, file, callback) => {
          const directory = join(process.cwd(), 'uploads', 'music');

          mkdirSync(directory, { recursive: true });
          callback(null, directory);
        },

        filename: (req, file, callback) => {
          const extension = extname(file.originalname).toLowerCase();

          callback(null, `${randomUUID()}${extension}`);
        },
      }),

      limits: {
        fileSize: 20 * 1024 * 1024,
      },

      fileFilter: (req, file, callback) => {
        const extension = extname(file.originalname).toLowerCase();

        const allowedExtensions = ['.mp3', '.wav', '.ogg'];

        const allowedMimeTypes = [
          'audio/mpeg',
          'audio/mp3',
          'audio/wav',
          'audio/x-wav',
          'audio/wave',
          'audio/ogg',
          'application/ogg',
        ];

        if (
          !allowedExtensions.includes(extension) ||
          !allowedMimeTypes.includes(file.mimetype)
        ) {
          return callback(
            new BadRequestException('Format file harus MP3, WAV, atau OGG.'),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  uploadMusic(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File,
    @Body('title') title?: string,
  ) {
    return this.musicService.uploadMusic(req.user.userId, file, title);
  }

  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Menghapus musik yang diunggah sendiri',
    description: 'Endpoint DELETE /music/:id.',
  })
  @ApiResponse({
    status: 200,
    description: 'Menghapus musik yang diunggah sendiri berhasil.',
  })
  @Delete(':id')
  deleteMusic(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.musicService.deleteMusic(req.user.userId, id);
  }

  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Memutar atau mengunduh file musik',
    description: 'Endpoint GET /music/:id/stream.',
  })
  @ApiProduces('audio/mpeg', 'audio/wav', 'audio/ogg')
  @ApiResponse({
    status: 200,
    description: 'Berhasil mengambil data dari endpoint.',
  })
  @Get(':id/stream')
  async streamMusic(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.musicService.getMusicFile(req.user.userId, id);

    res.set({
      'Content-Type': result.contentType,
      'Accept-Ranges': 'bytes',
    });

    return new StreamableFile(createReadStream(result.filePath));
  }
}
