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

@Controller('music')
@UseGuards(JwtAuthGuard)
export class MusicController {
  constructor(private readonly musicService: MusicService) {}

  @Get('default')
  getDefaultMusic() {
    return this.musicService.getDefaultMusic();
  }

  @Get('my')
  getMyMusic(@Req() req: AuthenticatedRequest) {
    return this.musicService.getMyMusic(req.user.userId);
  }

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

  @Delete(':id')
  deleteMusic(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.musicService.deleteMusic(req.user.userId, id);
  }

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
