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
import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';

import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { Query } from '@nestjs/common';
import { StatisticsQueryDto } from './dto/statistics-query.dto';

interface AuthenticatedRequest extends Request {
  user: {
    userId: number;
    email: string;
  };
}

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @ApiOperation({
    summary: 'Melihat ringkasan dashboard',
    description: 'Endpoint GET /dashboard.',
  })
  @ApiResponse({
    status: 200,
    description: 'Ringkasan tugas dan fokus hari ini.',
    schema: {
      type: 'object',
      example: {
        tasks: {
          total: 12,
          pending: 4,
          completed: 8,
          completedToday: 2,
          completionPercentage: 67,
        },
        focus: {
          sessionsToday: 3,
          totalFocusSecondsToday: 4500,
          totalFocusMinutesToday: 75,
        },
      },
    },
  })
  @Get()
  getDashboard(@Req() req: AuthenticatedRequest) {
    return this.dashboardService.getDashboard(req.user.userId);
  }

  @ApiOperation({
    summary: 'Melihat statistik fokus dan tugas',
    description: 'Endpoint GET /dashboard/statistics.',
  })
  @ApiResponse({
    status: 200,
    description: 'Data statistik sesuai rentang period yang diminta.',
    schema: {
      type: 'object',
      example: {
        period: 'weekly',
        data: [
          {
            period: '2026-50',
            focusSessions: 6,
            focusMinutes: 150,
            completedTasks: 3,
          },
        ],
      },
    },
  })
  @Get('statistics')
  getStatistics(
    @Req() req: AuthenticatedRequest,
    @Query() query: StatisticsQueryDto,
  ) {
    return this.dashboardService.getStatistics(
      req.user.userId,
      query.period ?? 'daily',
    );
  }
}
