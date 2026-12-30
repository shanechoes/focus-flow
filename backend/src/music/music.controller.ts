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
  Patch,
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
import { FavoriteMusicDto } from './dto/favorite-music.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../entities/user.entity';
import { ManagePlaylistDto } from './dto/manage-playlist.dto';
import { RecordPlaybackCompletedDto } from './dto/record-playback-completed.dto';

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
  @Post('playback-completed')
  recordCompletedPlayback(
    @Req() req: AuthenticatedRequest,
    @Body() body: RecordPlaybackCompletedDto,
  ) {
    return this.musicService.recordCompletedPlayback(req.user.userId, body);
  }

  @Get('playlists')
  getRecommendedPlaylists() {
    return this.musicService.getRecommendedPlaylists();
  }

  @Get('admin/playlists')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  getAdminPlaylists() {
    return this.musicService.getRecommendedPlaylists();
  }

  @Post('admin/playlists')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  createPlaylist(@Body() body: ManagePlaylistDto) {
    return this.musicService.createPlaylist(body);
  }

  @Patch('admin/playlists/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  updatePlaylist(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ManagePlaylistDto,
  ) {
    return this.musicService.updatePlaylist(id, body);
  }

  @Delete('admin/playlists/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  deletePlaylist(@Param('id', ParseIntPipe) id: number) {
    return this.musicService.deletePlaylist(id);
  }

  @Get('youtube/search')
  searchYouTube(@Query('q') query: string) {
    return this.musicService.searchYouTube(query);
  }

  @ApiOperation({
    summary: 'Melihat riwayat musik terbaru',
    description: 'Mengambil hingga 10 video YouTube yang terakhir diputar.',
  })
  @ApiResponse({
    status: 200,
    description: 'Berhasil mengambil riwayat musik terbaru.',
  })
  @Get('recent')
  getRecent(@Req() req: AuthenticatedRequest) {
    return this.musicService.getRecent(req.user.userId);
  }
  @ApiOperation({
    summary: 'Mencatat musik yang baru diputar',
    description: 'Menyimpan atau memperbarui riwayat pemutaran video YouTube.',
  })
  @ApiBody({
    description: 'Informasi video YouTube yang baru diputar.',
    schema: {
      type: 'object',
      required: ['videoId', 'title', 'channelName'],
      properties: {
        videoId: { type: 'string', example: 'jfKfPfyJRdk' },
        title: { type: 'string', example: 'lofi hip hop radio' },
        channelName: { type: 'string', example: 'Lofi Girl' },
        thumbnailUrl: {
          type: 'string',
          nullable: true,
          example: 'https://example.com/thumbnail.jpg',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Riwayat pemutaran musik berhasil dicatat.',
  })
  @Post('recent')
  recordRecent(
    @Req() req: AuthenticatedRequest,
    @Body() item: any,
  ) {
    return this.musicService.recordRecent(req.user.userId, item);
  }
  @ApiOperation({
    summary: 'Menghapus item riwayat musik',
    description: 'Menghapus item riwayat berdasarkan ID milik pengguna aktif.',
  })
  @ApiParam({
    name: 'id',
    description: 'ID numerik item riwayat musik.',
    type: Number,
    example: 1,
  })
  @ApiResponse({
    status: 200,
    description: 'Operasi penghapusan riwayat berhasil.',
    schema: {
      type: 'object',
      properties: { success: { type: 'boolean', example: true } },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'ID riwayat bukan bilangan bulat yang valid.',
  })
  @Delete('recent/:id')
  deleteRecent(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.musicService.deleteRecent(req.user.userId, id);
  }
  @ApiOperation({
    summary: 'Melihat musik favorit',
    description: 'Mengambil daftar YouTube dan My Music yang difavoritkan.',
  })
  @ApiResponse({
    status: 200,
    description: 'Berhasil mengambil daftar musik favorit.',
  })
  @Get('favorites')
  getFavorites(@Req() req: AuthenticatedRequest) {
    return this.musicService.getFavorites(req.user.userId);
  }
  @ApiOperation({
    summary: 'Menambahkan musik ke favorit',
    description:
      'Tambahkan video YouTube dengan videoId atau musik pribadi dengan musicId.',
  })
  @ApiBody({
    description:
      'Untuk YouTube, isi musicType "youtube" dan videoId. Untuk musik pribadi, isi musicType "my_music" dan musicId.',
    schema: {
      type: 'object',
      required: ['musicType', 'title'],
      properties: {
        musicType: {
          type: 'string',
          enum: ['youtube', 'my_music'],
          example: 'youtube',
        },
        videoId: { type: 'string', example: 'jfKfPfyJRdk' },
        musicId: { type: 'integer', minimum: 1, example: 1 },
        title: { type: 'string', example: 'lofi hip hop radio' },
        channelName: { type: 'string', example: 'Lofi Girl' },
        thumbnailUrl: {
          type: 'string',
          nullable: true,
          example: 'https://example.com/thumbnail.jpg',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Musik berhasil ditambahkan ke favorit.',
  })
  @ApiResponse({
    status: 400,
    description: 'Data favorit tidak valid atau videoId tidak diberikan.',
  })
  @ApiResponse({
    status: 404,
    description: 'Musik pribadi tidak ditemukan atau bukan milik pengguna.',
  })
  @Post('favorites')
  addFavorite(
    @Req() req: AuthenticatedRequest,
    @Body() item: FavoriteMusicDto,
  ) {
    return this.musicService.addFavorite(req.user.userId, item);
  }
  @ApiOperation({
    summary: 'Menghapus musik dari favorit',
    description: 'Menghapus item favorit berdasarkan ID milik pengguna aktif.',
  })
  @ApiParam({
    name: 'id',
    description: 'ID numerik item favorit.',
    type: Number,
    example: 1,
  })
  @ApiResponse({
    status: 200,
    description: 'Operasi penghapusan favorit berhasil.',
    schema: {
      type: 'object',
      properties: { success: { type: 'boolean', example: true } },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'ID favorit bukan bilangan bulat yang valid.',
  })
  @Delete('favorites/:id')
  deleteFavorite(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.musicService.deleteFavorite(req.user.userId, id);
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
