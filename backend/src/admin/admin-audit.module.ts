import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAuditLog } from '../entities/admin-audit-log.entity';
import { AdminAuditController } from './admin-audit.controller';
import { AdminAuditService } from './admin-audit.service';

@Module({
  imports: [TypeOrmModule.forFeature([AdminAuditLog])],
  controllers: [AdminAuditController],
  providers: [AdminAuditService, RolesGuard],
  exports: [AdminAuditService],
})
export class AdminAuditModule {}
