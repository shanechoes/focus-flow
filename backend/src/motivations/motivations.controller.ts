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
import { Controller, Get, UseGuards } from '@nestjs/common';

import { MotivationsService } from './motivations.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('motivations')
@ApiBearerAuth()
@Controller('motivations')
@UseGuards(JwtAuthGuard)
export class MotivationsController {
  constructor(private readonly motivationsService: MotivationsService) {}

  @ApiOperation({
    summary: 'Melihat kutipan motivasi hari ini',
    description: 'Endpoint GET /motivations/today.',
  })
  @ApiResponse({
    status: 200,
    description: 'Kutipan yang berlaku hari ini.',
    schema: {
      type: 'object',
      example: {
        date: '2026-12-18',
        motivation: {
          id: 20610,
          quote: 'Small steps every day lead to big results.',
          author: 'FocusFlow',
        },
      },
    },
  })
  @Get('today')
  getTodayMotivation() {
    return this.motivationsService.getTodayMotivation();
  }
}
