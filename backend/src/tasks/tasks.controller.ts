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
} from '@nestjs/common';

import { TasksService } from './tasks.service';

import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { GetTasksQueryDto } from './dto/get-tasks-query.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface AuthenticatedRequest {
  user: {
    userId: number;
    email: string;
  };
}

@Controller('tasks')
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(
    private readonly tasksService: TasksService,
  ) {}

  // GET /tasks
  @Get()
  findAll(
    @Request() req: any,
    @Query() filters: GetTasksQueryDto,
  ) {
    return this.tasksService.findAll(
      req.user.userId,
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
      req.user.email,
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
    );
  }
}