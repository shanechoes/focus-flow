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
  constructor(private readonly pomodoroService: PomodoroService) {}

  // GET /pomodoro/settings
  @ApiOperation({
    summary: 'Melihat pengaturan timer Pomodoro',
    description: 'Endpoint GET /pomodoro/settings.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat pengaturan timer Pomodoro berhasil.',
  })
  @Get('settings')
  getSettings(@Request() req: any) {
    return this.pomodoroService.getSettings(req.user.userId);
  }

  // PATCH /pomodoro/settings
  @ApiOperation({
    summary: 'Memperbarui pengaturan timer Pomodoro',
    description: 'Endpoint PATCH /pomodoro/settings.',
  })
  @ApiResponse({
    status: 200,
    description: 'Memperbarui pengaturan timer Pomodoro berhasil.',
  })
  @Patch('settings')
  updateSettings(@Request() req: any, @Body() dto: UpdatePomodoroSettingsDto) {
    return this.pomodoroService.updateSettings(req.user.userId, dto);
  }

  // GET /pomodoro/active
  @ApiOperation({
    summary: 'Melihat sesi Pomodoro yang sedang aktif',
    description: 'Endpoint GET /pomodoro/active.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat sesi Pomodoro yang sedang aktif berhasil.',
  })
  @Get('active')
  getActiveSession(@Request() req: any) {
    return this.pomodoroService.getActiveSession(req.user.userId);
  }

  // POST /pomodoro/sessions/start
  @ApiOperation({
    summary: 'Memulai sesi Pomodoro',
    description: 'Endpoint POST /pomodoro/sessions/start.',
  })
  @ApiResponse({
    status: 201,
    description:
      'Sesi dimulai; remainingSeconds berisi durasi awal dalam detik.',
    schema: {
      type: 'object',
      example: {
        message: 'Sesi berhasil dimulai.',
        session: {
          id: 31,
          userId: 12,
          taskId: 24,
          sessionType: 'Focus',
          plannedDurationSeconds: 1500,
          actualDurationSeconds: 0,
          startedAt: '2026-12-18T04:00:00.000Z',
          endedAt: null,
          pausedAt: null,
          totalPausedSeconds: 0,
          status: 'Running',
        },
        remainingSeconds: 1500,
      },
    },
  })
  @Post('sessions/start')
  startSession(@Request() req: any, @Body() dto: StartSessionDto) {
    return this.pomodoroService.startSession(req.user.userId, dto);
  }

  // PATCH /pomodoro/sessions/:id/pause
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Menjeda sesi Pomodoro',
    description: 'Endpoint PATCH /pomodoro/sessions/:id/pause.',
  })
  @ApiResponse({ status: 200, description: 'Menjeda sesi Pomodoro berhasil.' })
  @Patch('sessions/:id/pause')
  pauseSession(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.pomodoroService.pauseSession(req.user.userId, id);
  }

  // PATCH /pomodoro/sessions/:id/resume
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Melanjutkan sesi Pomodoro',
    description: 'Endpoint PATCH /pomodoro/sessions/:id/resume.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melanjutkan sesi Pomodoro berhasil.',
  })
  @Patch('sessions/:id/resume')
  resumeSession(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.pomodoroService.resumeSession(req.user.userId, id);
  }

  // PATCH /pomodoro/sessions/:id/complete
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Menyelesaikan sesi Pomodoro',
    description: 'Endpoint PATCH /pomodoro/sessions/:id/complete.',
  })
  @ApiResponse({
    status: 200,
    description: 'Menyelesaikan sesi Pomodoro berhasil.',
  })
  @Patch('sessions/:id/complete')
  completeSession(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.pomodoroService.completeSession(req.user.userId, id);
  }

  // PATCH /pomodoro/sessions/:id/interrupt
  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Menghentikan sesi Pomodoro sebelum selesai',
    description: 'Endpoint PATCH /pomodoro/sessions/:id/interrupt.',
  })
  @ApiResponse({
    status: 200,
    description: 'Menghentikan sesi Pomodoro sebelum selesai berhasil.',
  })
  @Patch('sessions/:id/interrupt')
  interruptSession(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.pomodoroService.interruptSession(req.user.userId, id);
  }

  // GET /pomodoro/sessions
  @ApiOperation({
    summary: 'Melihat riwayat sesi Pomodoro',
    description: 'Endpoint GET /pomodoro/sessions.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat riwayat sesi Pomodoro berhasil.',
  })
  @Get('sessions')
  getSessions(@Request() req: any, @Query() query: GetSessionsQueryDto) {
    return this.pomodoroService.getSessions(req.user.userId, query);
  }
}
