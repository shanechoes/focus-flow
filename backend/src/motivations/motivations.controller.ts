import {
  Controller,
  Get,
  UseGuards,
} from '@nestjs/common';

import { MotivationsService } from './motivations.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('motivations')
@UseGuards(JwtAuthGuard)
export class MotivationsController {
  constructor(
    private readonly motivationsService: MotivationsService,
  ) {}

  @Get('today')
  getTodayMotivation() {
    return this.motivationsService.getTodayMotivation();
  }
}
