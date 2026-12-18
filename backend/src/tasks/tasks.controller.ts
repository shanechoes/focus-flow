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
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseIntPipe,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { mkdirSync, createReadStream } from 'fs';
import { extname, join } from 'path';

import { TasksService } from './tasks.service';

import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { GetTasksQueryDto } from './dto/get-tasks-query.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UserRole } from '../entities/user.entity';

interface AuthenticatedRequest {
  user: {
    userId: number;
    role: UserRole;
  };
}

@ApiTags('tasks')
@ApiBearerAuth()
@Controller('tasks')
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  // GET /tasks
  @ApiOperation({
    summary: 'Melihat daftar tugas sesuai peran pengguna',
    description: 'Endpoint GET /tasks.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat daftar tugas sesuai peran pengguna berhasil.',
  })
  @Get()
  findAll(@Request() req: any, @Query() filters: GetTasksQueryDto) {
    return this.tasksService.findAll(req.user.userId, req.user.role, filters);
  }

  // GET /tasks/:id
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Melihat detail satu tugas',
    description: 'Endpoint GET /tasks/:id.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat detail satu tugas berhasil.',
  })
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number, @Request() req: any) {
    return this.tasksService.findOne(id, req.user.userId, req.user.role);
  }

  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Mengunduh gambar tugas',
    description: 'Endpoint GET /tasks/:id/image.',
  })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiResponse({
    status: 200,
    description: 'Berhasil mengambil data dari endpoint.',
  })
  @Get(':id/image')
  async getImage(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    const result = await this.tasksService.getImage(
      id,
      req.user.userId,
      req.user.role,
    );

    return new StreamableFile(createReadStream(result.filePath), {
      type: result.contentType,
    });
  }

  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Mengunggah atau mengganti gambar tugas',
    description: 'Endpoint POST /tasks/:id/image.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Berhasil menjalankan operasi endpoint.',
  })
  @Post(':id/image')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, callback) => {
          const directory = join(process.cwd(), 'uploads', 'tasks');
          mkdirSync(directory, { recursive: true });
          callback(null, directory);
        },
        filename: (_req, file, callback) => {
          callback(
            null,
            `${randomUUID()}${extname(file.originalname).toLowerCase()}`,
          );
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        const extension = extname(file.originalname).toLowerCase();
        const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
        const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];

        if (
          !allowedExtensions.includes(extension) ||
          !allowedMimeTypes.includes(file.mimetype)
        ) {
          return callback(
            new BadRequestException(
              'Format gambar harus JPG, JPEG, PNG, atau WEBP.',
            ),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  async uploadImage(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Pilih gambar tugas terlebih dahulu.');
    }

    return this.tasksService.updateImage(
      id,
      req.user.userId,
      req.user.role,
      file,
    );
  }

  // POST /tasks
  @ApiOperation({
    summary: 'Membuat tugas',
    description: 'Endpoint POST /tasks.',
  })
  @ApiResponse({
    status: 201,
    description: 'Tugas yang tersimpan.',
    schema: {
      type: 'object',
      example: {
        id: 24,
        userId: 12,
        supervisorId: null,
        title: 'Menyelesaikan laporan',
        description: 'Laporan mingguan',
        imagePath: null,
        supervisorEmail: null,
        deadline: '2026-12-31T17:00:00.000Z',
        startedAt: null,
        priority: 'High',
        status: 'Pending',
        createdAt: '2026-12-18T04:00:00.000Z',
        completedAt: null,
      },
    },
  })
  @Post()
  create(@Body() createTaskDto: CreateTaskDto, @Request() req: any) {
    return this.tasksService.create(
      createTaskDto,
      req.user.userId,
      req.user.role,
    );
  }

  // PATCH /tasks/:id
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Memperbarui informasi tugas',
    description: 'Endpoint PATCH /tasks/:id.',
  })
  @ApiResponse({
    status: 200,
    description: 'Tugas setelah perubahan tersimpan.',
    schema: {
      type: 'object',
      example: {
        id: 24,
        userId: 12,
        supervisorId: null,
        title: 'Laporan final',
        description: null,
        imagePath: null,
        supervisorEmail: null,
        deadline: null,
        startedAt: null,
        priority: 'Medium',
        status: 'Pending',
        createdAt: '2026-12-18T04:00:00.000Z',
        completedAt: null,
      },
    },
  })
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateTaskDto: UpdateTaskDto,
    @Request() req: any,
  ) {
    return this.tasksService.update(
      id,
      updateTaskDto,
      req.user.userId,
      req.user.role,
    );
  }

  // PATCH /tasks/:id/complete
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Menandai tugas selesai',
    description: 'Endpoint PATCH /tasks/:id/complete.',
  })
  @ApiResponse({ status: 200, description: 'Menandai tugas selesai berhasil.' })
  @Patch(':id/complete')
  complete(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.tasksService.complete(id, req.user.userId, req.user.role);
  }

  // PATCH /tasks/:id/start
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Memulai tugas',
    description: 'Endpoint PATCH /tasks/:id/start.',
  })
  @ApiResponse({ status: 200, description: 'Memulai tugas berhasil.' })
  @Patch(':id/start')
  start(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.tasksService.start(id, req.user.userId, req.user.role);
  }

  // PATCH /tasks/:id/restore
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Mengembalikan tugas ke status Pending',
    description: 'Endpoint PATCH /tasks/:id/restore.',
  })
  @ApiResponse({
    status: 200,
    description: 'Mengembalikan tugas ke status Pending berhasil.',
  })
  @Patch(':id/restore')
  restore(@Param('id', ParseIntPipe) id: number, @Request() req: any) {
    return this.tasksService.restore(id, req.user.userId, req.user.role);
  }

  // DELETE /tasks/:id
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Menghapus tugas',
    description: 'Endpoint DELETE /tasks/:id.',
  })
  @ApiResponse({ status: 200, description: 'Menghapus tugas berhasil.' })
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number, @Request() req: any) {
    return this.tasksService.remove(id, req.user.userId, req.user.role);
  }
}
