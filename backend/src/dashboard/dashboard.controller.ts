import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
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

  @Get()
  getDashboard(@Req() req: AuthenticatedRequest) {
    return this.dashboardService.getDashboard(req.user.userId);
  }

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

