import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';

import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../entities/user.entity';

import { Query } from '@nestjs/common';
import { StatisticsQueryDto } from './dto/statistics-query.dto';

interface AuthenticatedRequest extends Request {
  user: {
    userId: number;
    email: string;
    role: UserRole;
  };
}

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  getDashboard(@Req() req: AuthenticatedRequest) {
    return this.dashboardService.getDashboard(req.user.userId);
  }

  @Get('admin/overview')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  getAdminOverview() {
    return this.dashboardService.getAdminOverview();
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
