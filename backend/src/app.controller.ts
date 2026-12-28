import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@ApiTags('general')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @ApiOperation({
    summary: 'Memeriksa layanan backend',
    description: 'Endpoint GET /.',
  })
  @ApiResponse({
    status: 200,
    description: 'Memeriksa layanan backend berhasil.',
  })
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
