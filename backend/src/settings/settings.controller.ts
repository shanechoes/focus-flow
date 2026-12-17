import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  Controller,
  Get,
  Patch,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';

import { SettingsService } from './settings.service';
import { UpdateThemeDto } from './dto/update-theme.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface AuthenticatedRequest {
  user: {
    userId: number;
    email: string;
  };
}

@ApiTags('settings')
@ApiBearerAuth()
@Controller('settings')
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
  ) {}

  @Get()
  async getSettings(@Req() req: AuthenticatedRequest) {
    return this.settingsService.getSettings(req.user.userId);
  }

  @Patch()
  async updateTheme(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateThemeDto,
  ) {
    return this.settingsService.updateTheme(
      req.user.userId,
      dto,
    );
  }
}

