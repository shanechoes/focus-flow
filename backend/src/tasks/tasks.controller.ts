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
import { GetAdminTasksQueryDto } from './dto/get-admin-tasks-query.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../entities/user.entity';

interface AuthenticatedRequest {
  user: {
    userId: number;
    role: UserRole;
  };
}

@Controller('tasks')
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(
    private readonly tasksService: TasksService,
  ) {}

  @Get('admin')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  findAllForAdmin(@Query() filters: GetAdminTasksQueryDto) {
    return this.tasksService.findAllForAdmin(filters);
  }

  // GET /tasks
  @Get()
  findAll(
    @Request() req: any,
    @Query() filters: GetTasksQueryDto,
  ) {
    return this.tasksService.findAll(
      req.user.userId,
      req.user.role,
      filters,
    );
  }

  @Get('personal')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERVISOR)
  findPersonal(
    @Request() req: AuthenticatedRequest,
    @Query() filters: GetTasksQueryDto,
  ) {
    return this.tasksService.findPersonal(
      req.user.userId,
      req.user.role,
      filters,
    );
  }

  // GET /tasks/:id
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: any,
  ) {
    return this.tasksService.findOne(
      id,
      req.user.userId,
      req.user.role,
    );
  }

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
          callback(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`);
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
  @Post()
  create(
    @Body() createTaskDto: CreateTaskDto,
    @Request() req: any,
  ) {
    return this.tasksService.create(
      createTaskDto,
      req.user.userId,
      req.user.role,
    );
  }

  @Post('personal')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPERVISOR)
  createPersonal(
    @Body() createTaskDto: CreateTaskDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.tasksService.createPersonal(
      createTaskDto,
      req.user.userId,
      req.user.role,
    );
  }

  // PATCH /tasks/:id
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
  @Patch(':id/complete')
  complete(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.tasksService.complete(
      id,
      req.user.userId,
      req.user.role,
    );
  }

  // PATCH /tasks/:id/start
  @Patch(':id/start')
  start(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.tasksService.start(
      id,
      req.user.userId,
      req.user.role,
    );
  }

  // PATCH /tasks/:id/restore
  @Patch(':id/restore')
  restore(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: any,
  ) {
    return this.tasksService.restore(
      id,
      req.user.userId,
      req.user.role,
    );
  }

  // DELETE /tasks/:id
  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: any,
  ) {
    return this.tasksService.remove(
      id,
      req.user.userId,
      req.user.role,
    );
  }
}