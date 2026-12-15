import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@gcp/shared';
import { SystemAdminService } from './system-admin.service';
import { JobsService } from './jobs.service';
import {
  AdminAuthGuard,
  AuthenticatedAdmin,
  CurrentAdmin,
  RequirePermissions,
} from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Super Admin System, Staff, Reports & Security')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('api/v1/admin')
export class SystemAdminController {
  constructor(
    private readonly sys: SystemAdminService,
    private readonly jobs: JobsService,
    private readonly prisma: PrismaService,
  ) {}

  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  @Get('dashboard')
  async dashboard(@Query('days') days?: string) {
    const data = await this.sys.getDashboardAnalytics(days ? Number(days) : 30);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.REPORTS_VIEW)
  @Get('reports')
  async reports(
    @Query('days') days?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const data = await this.sys.getReportsAnalytics({
      days: days ? Number(days) : undefined,
      from: from || undefined,
      to: to || undefined,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Get('staff')
  async staffOverview() {
    const data = await this.sys.listStaffAndRoles();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Post('staff')
  async createStaff(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body()
    body: { email: string; fullName: string; password: string; roleId: string },
  ) {
    const data = await this.sys.createStaffMember(
      admin.adminUserId,
      admin.email,
      body,
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Put('staff/:id/overrides')
  async upsertStaffOverride(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { permissionId: string; allow: boolean; reason?: string },
  ) {
    const data = await this.sys.setStaffPermissionOverride(admin, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Delete('staff/:id/overrides/:permissionId')
  async deleteStaffOverride(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Param('permissionId') permissionId: string,
  ) {
    const data = await this.sys.removeStaffPermissionOverride(admin, id, permissionId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  @Get('roles')
  async roles() {
    const data = await this.sys.listStaffAndRoles();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  @Put('roles/:id/permissions')
  async updateRolePermissions(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { permissionIds: string[] },
  ) {
    const data = await this.sys.updateRolePermissions(
      admin.adminUserId,
      admin.email,
      id,
      body.permissionIds,
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INTEGRATIONS_MANAGE)
  @Get('integrations')
  async integrations() {
    const data = await this.sys.listIntegrations();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INTEGRATIONS_MANAGE)
  @Put('integrations/:code/credentials')
  async saveIntegration(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('code') code: string,
    @Body() body: { credentials: Record<string, string>; config?: Record<string, any> },
  ) {
    const data = await this.sys.saveIntegrationCredentials(
      admin.adminUserId,
      admin.email,
      code,
      body,
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INTEGRATIONS_MANAGE)
  @Post('integrations/:code/toggle')
  async toggleIntegration(
    @Param('code') code: string,
    @Body() body: { enable: boolean },
  ) {
    const data = await this.sys.testAndToggleIntegration(code, body.enable);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Get('settings')
  async settings(@Query('search') search?: string) {
    const data = await this.sys.listSettings(search);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Put('settings/:key')
  async updateSetting(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('key') key: string,
    @Body() body: { value: unknown },
  ) {
    const data = await this.sys.updateSetting(
      admin.adminUserId,
      admin.email,
      key,
      body.value,
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.AUDIT_VIEW)
  @Get('audit-logs')
  async auditLogs() {
    const data = await this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.BACKUPS_MANAGE)
  @Get('backups')
  async listBackups() {
    const data = await this.prisma.backupRecord.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.BACKUPS_MANAGE)
  @Post('backups')
  async createBackup(@CurrentAdmin() admin: AuthenticatedAdmin) {
    const data = await this.sys.createEncryptedBackup(
      admin.adminUserId,
      admin.email,
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SYSTEM_HEALTH_VIEW)
  @Get('health')
  async systemHealth() {
    const data = await this.sys.getSystemHealth();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  @Post('roles')
  async createCustomRole(
    @Body() body: { name: string; description?: string; permissionIds: string[] },
  ) {
    const slug = body.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    const role = await this.prisma.role.create({
      data: {
        slug,
        name: body.name.trim(),
        description: body.description,
        isSystem: false,
        permissions: {
          create: (body.permissionIds || []).map((permissionId) => ({ permissionId })),
        },
      },
      include: { permissions: { include: { permission: true } } },
    });
    return { success: true, data: role };
  }

  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Patch('staff/:id')
  async updateStaffStatus(
    @Param('id') id: string,
    @Body() body: { isActive?: boolean },
  ) {
    const data = await this.prisma.adminUser.update({
      where: { id },
      data: { ...(body.isActive !== undefined ? { isActive: body.isActive } : {}) },
      select: { id: true, email: true, fullName: true, isActive: true },
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INTEGRATIONS_MANAGE)
  @Post('webhooks')
  async createWebhook(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() body: { name: string; url: string; events: string[]; secret?: string },
  ) {
    const data = await this.sys.createWebhookEndpoint(admin.adminUserId, admin.email, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INTEGRATIONS_MANAGE)
  @Delete('webhooks/:id')
  async deleteWebhook(@Param('id') id: string) {
    await this.prisma.webhookEndpoint.delete({ where: { id } });
    return { success: true, data: { deleted: true } };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_MANAGE)
  @Delete('security/sessions/:id')
  async revokeAdminSession(@Param('id') id: string) {
    await this.prisma.adminSession.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
    return { success: true, data: { revoked: true } };
  }

  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Post('settings/:key/rollback')
  async rollbackSetting(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('key') key: string,
  ) {
    const data = await this.sys.rollbackSetting(admin.adminUserId, admin.email, key);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.BACKUPS_MANAGE)
  @Get('backups/:id/verify')
  async verifyBackup(@Param('id') id: string) {
    const data = await this.sys.verifyBackup(id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.BACKUPS_MANAGE)
  @Post('backups/:id/restore')
  async restoreBackup(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { mode?: 'DRY_RUN' | 'RESTORE_CONFIG' },
  ) {
    const data = await this.sys.restoreBackup(
      admin.adminUserId,
      admin.email,
      id,
      body?.mode || 'DRY_RUN',
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INTEGRATIONS_MANAGE)
  @Post('webhooks/:id/test')
  async testWebhook(
    @Param('id') id: string,
    @Body() body?: { event?: string; payload?: Record<string, any> },
  ) {
    const data = await this.jobs.dispatchOutgoingWebhook(
      id,
      body?.event || 'webhook.test',
      body?.payload || { source: 'super-admin-test', ts: new Date().toISOString() },
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INTEGRATIONS_MANAGE)
  @Post('webhooks/deliveries/:id/retry')
  async retryWebhookDelivery(@Param('id') id: string) {
    const data = await this.jobs.retryWebhookDelivery(id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SYSTEM_HEALTH_VIEW)
  @Get('jobs')
  async jobsOverview() {
    const data = await this.jobs.getMonitoringOverview();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SYSTEM_HEALTH_VIEW)
  @Post('jobs/:name/run')
  async runJob(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('name') name: string,
    @Body() body?: { idempotencyKey?: string; payload?: Record<string, any> },
  ) {
    const data = await this.jobs.enqueueAndRun(name, body?.payload || {}, {
      idempotencyKey: body?.idempotencyKey,
      actorEmail: admin.email,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SYSTEM_HEALTH_VIEW)
  @Post('jobs/executions/:id/retry')
  async retryJobExecution(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.jobs.retryExecution(id, admin.email);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.REPORTS_EXPORT)
  @Get('reports/export')
  async exportOrdersReport() {
    const orders = await this.prisma.order.findMany({
      orderBy: { placedAt: 'desc' },
      take: 500,
      select: {
        orderNumber: true,
        status: true,
        paymentType: true,
        paymentMethod: true,
        currencyCode: true,
        totalAmount: true,
        countryCode: true,
        placedAt: true,
      },
    });
    const header = 'orderNumber,status,paymentType,paymentMethod,currency,totalAmount,country,placedAt';
    const rows = orders.map((o) =>
      [o.orderNumber, o.status, o.paymentType, o.paymentMethod, o.currencyCode, o.totalAmount, o.countryCode, o.placedAt.toISOString()].join(','),
    );
    return { success: true, data: { csv: [header, ...rows].join('\n'), count: orders.length } };
  }

  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  @Get('approvals')
  async listApprovals() {
    const data = await this.prisma.approvalRequest.findMany({
      include: {
        requester: { select: { email: true, fullName: true } },
        reviewer: { select: { email: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORDERS_APPROVE)
  @Post('approvals/:id/decide')
  async decideApproval(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { decision: 'APPROVED' | 'REJECTED'; note?: string },
  ) {
    const existing = await this.prisma.approvalRequest.findUnique({ where: { id } });
    if (!existing) return { success: false, message: 'Approval request not found' };

    const updated = await this.prisma.approvalRequest.update({
      where: { id },
      data: {
        status: body.decision,
        reviewerId: admin.adminUserId,
        decisionNote: body.note,
        decidedAt: new Date(),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: `APPROVAL_${body.decision}`,
        resource: 'approval_requests',
        resourceId: id,
        afterData: { actionType: existing.actionType, resourceId: existing.resourceId, note: body.note },
      },
    });

    return { success: true, data: updated };
  }

  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Get('feature-flags')
  async listFeatureFlags() {
    const data = await this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Put('feature-flags/:key')
  async upsertFeatureFlag(
    @Param('key') key: string,
    @Body() body: { name?: string; description?: string; isEnabled: boolean },
  ) {
    const data = await this.prisma.featureFlag.upsert({
      where: { key },
      update: { isEnabled: body.isEnabled, ...(body.name ? { name: body.name } : {}) },
      create: {
        key,
        name: body.name || key,
        description: body.description,
        isEnabled: body.isEnabled,
      },
    });
    return { success: true, data };
  }
}
