import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MotivationsController } from './motivations.controller';
import { MotivationsService } from './motivations.service';

import { Motivation } from '../entities/motivation.entity';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Motivation]),
    AuthModule,
  ],
  controllers: [MotivationsController],
  providers: [MotivationsService],
})
export class MotivationsModule {}
