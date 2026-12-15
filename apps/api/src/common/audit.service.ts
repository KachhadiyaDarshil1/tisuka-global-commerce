import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntryInput {
  adminUserId?: string;
  actorEmail?: string;
  action: string;
  resource: string;
  resourceId?: string;
  beforeData?: unknown;
  afterData?: unknown;
  ipAddress?: string;
  requestId?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntryInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        adminUserId: entry.adminUserId,
        actorEmail: entry.actorEmail,
        action: entry.action,
        resource: entry.resource,
        resourceId: entry.resourceId,
        beforeData: entry.beforeData as any,
        afterData: entry.afterData as any,
        ipAddress: entry.ipAddress,
        requestId: entry.requestId,
      },
    });
  }
}
