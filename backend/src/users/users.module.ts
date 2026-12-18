import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { User } from '../entities/user.entity';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PasswordResetService } from '../auth/password-reset.service';
import { AdminAuditModule } from '../admin/admin-audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([User]), AdminAuditModule],
  controllers: [UsersController],
  providers: [UsersService, RolesGuard, PasswordResetService],
  exports: [UsersService, PasswordResetService],
})
export class UsersModule {}