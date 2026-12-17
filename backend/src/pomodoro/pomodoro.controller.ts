import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Request,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';

import { PomodoroService } from './pomodoro.service';

import { StartSessionDto } from './dto/start-session.dto';
import { UpdatePomodoroSettingsDto } from './dto/update-pomodoro-settings.dto';
import { GetSessionsQueryDto } from './dto/get-sessions-query.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('pomodoro')
@ApiBearerAuth()
@Controller('pomodoro')
@UseGuards(JwtAuthGuard)
export class PomodoroController {
  constructor(
    private readonly pomodoroService: PomodoroService,
  ) {}

  // GET /pomodoro/settings
  @Get('settings')
  getSettings(@Request() req: any) {
    return this.pomodoroService.getSettings(
      req.user.userId,
    );
  }

  // PATCH /pomodoro/settings
  @Patch('settings')
  updateSettings(
    @Request() req: any,
    @Body() dto: UpdatePomodoroSettingsDto,
  ) {
    return this.pomodoroService.updateSettings(
      req.user.userId,
      dto,
    );
  }

  // GET /pomodoro/active
  @Get('active')
  getActiveSession(@Request() req: any) {
    return this.pomodoroService.getActiveSession(
      req.user.userId,
    );
  }

  // POST /pomodoro/sessions/start
  @Post('sessions/start')
  startSession(
    @Request() req: any,
    @Body() dto: StartSessionDto,
  ) {
    return this.pomodoroService.startSession(
      req.user.userId,
      dto,
    );
  }

  // PATCH /pomodoro/sessions/:id/pause
  @Patch('sessions/:id/pause')
  pauseSession(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.pomodoroService.pauseSession(
      req.user.userId,
      id,
    );
  }

  // PATCH /pomodoro/sessions/:id/resume
  @Patch('sessions/:id/resume')
  resumeSession(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.pomodoroService.resumeSession(
      req.user.userId,
      id,
    );
  }

  // PATCH /pomodoro/sessions/:id/complete
  @Patch('sessions/:id/complete')
  completeSession(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.pomodoroService.completeSession(
      req.user.userId,
      id,
    );
  }

  // PATCH /pomodoro/sessions/:id/interrupt
  @Patch('sessions/:id/interrupt')
  interruptSession(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.pomodoroService.interruptSession(
      req.user.userId,
      id,
    );
  }

  // GET /pomodoro/sessions
  @Get('sessions')
  getSessions(
    @Request() req: any,
    @Query() query: GetSessionsQueryDto,
  ) {
    return this.pomodoroService.getSessions(
      req.user.userId,
      query,
    );
  }
}

