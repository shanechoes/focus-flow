import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AdminAuditLog } from '../entities/admin-audit-log.entity';
import { GetAdminAuditLogsQueryDto } from './dto/get-admin-audit-logs-query.dto';

export interface AdminAuditEvent {
  actorUserId: number;
  action: string;
  targetType: string;
  targetId?: number | null;
  details?: Record<string, unknown> | null;
}

@Injectable()
export class AdminAuditService {
  constructor(
    @InjectRepository(AdminAuditLog)
    private readonly auditRepository: Repository<AdminAuditLog>,
  ) {}

  async record(event: AdminAuditEvent, manager?: EntityManager) {
    const repository =
      manager?.getRepository(AdminAuditLog) ?? this.auditRepository;
    await repository.save(
      repository.create({
        ...event,
        targetId: event.targetId ?? null,
        details: event.details ?? null,
      }),
    );
  }

  async list(query: GetAdminAuditLogsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const [data, total] = await this.auditRepository
      .createQueryBuilder('audit')
      .leftJoin('audit.actor', 'actor')
      .addSelect(['actor.id', 'actor.name', 'actor.email'])
      .orderBy('audit.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }
}
