import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { AuditService } from '../../common/audit.service';
import { RedisService } from '../../common/redis.service';
import { ShiprocketService } from '../../common/shiprocket.service';
import { InventoryService } from '../inventory/inventory.service';

@Injectable()
export class SystemAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly inventory: InventoryService,
    private readonly shiprocket: ShiprocketService,
  ) {}

  async getDashboardAnalytics(days = 30) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(startOfToday.getFullYear(), startOfToday.getMonth(), 1);

    const [
      orders,
      totalCustomers,
      newCustomers,
      totalProducts,
      inventoryItems,
      refundsAgg,
      paymentAttemptsTotal,
      paymentAttemptsSuccess,
      recentAudit,
      bestSelling,
      searchLogs,
    ] = await Promise.all([
      this.prisma.order.findMany({
        where: { placedAt: { gte: since } },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          totalAmount: true,
          placedAt: true,
          currencyCode: true,
        },
        orderBy: { placedAt: 'desc' },
      }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: since } } }),
      this.prisma.product.count({ where: { status: 'ACTIVE' } }),
      this.prisma.inventoryItem.findMany({
        include: { product: { select: { name: true, sku: true } } },
      }),
      this.prisma.refund.aggregate({
        where: { status: 'PROCESSED' },
        _sum: { amount: true },
        _count: { id: true },
      }),
      this.prisma.paymentAttempt.count({ where: { createdAt: { gte: since } } }),
      this.prisma.paymentAttempt.count({
        where: { createdAt: { gte: since }, status: 'VERIFIED' },
      }),
      this.prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 12 }),
      this.prisma.product.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { salesCount: 'desc' },
        take: 5,
        select: { id: true, name: true, sku: true, salesCount: true, basePrice: true },
      }),
      this.prisma.searchQueryLog.groupBy({
        by: ['query'],
        _count: { query: true },
        orderBy: { _count: { query: 'desc' } },
        take: 8,
      }),
    ]);

    const paidOrders = orders.filter((o) => o.paymentStatus !== 'FAILED');
    const totalRevenue = paidOrders.reduce((s, o) => s + Number(o.totalAmount), 0);
    const todaySales = paidOrders
      .filter((o) => o.placedAt >= startOfToday)
      .reduce((s, o) => s + Number(o.totalAmount), 0);
    const monthlySales = paidOrders
      .filter((o) => o.placedAt >= startOfMonth)
      .reduce((s, o) => s + Number(o.totalAmount), 0);

    const lowStock = inventoryItems.filter(
      (i) => i.onHand - i.reserved > 0 && i.onHand - i.reserved <= i.reorderPoint,
    );
    const outOfStock = inventoryItems.filter((i) => i.onHand - i.reserved <= 0);

    const salesByDayMap = new Map<string, { date: string; revenue: number; orders: number }>();
    for (const o of paidOrders) {
      const day = o.placedAt.toISOString().slice(0, 10);
      const cur = salesByDayMap.get(day) || { date: day, revenue: 0, orders: 0 };
      cur.revenue += Number(o.totalAmount);
      cur.orders += 1;
      salesByDayMap.set(day, cur);
    }

    return {
      kpis: {
        totalRevenue,
        todaySales,
        monthlySales,
        totalOrders: orders.length,
        pendingOrders: orders.filter((o) => ['CONFIRMED', 'PROCESSING', 'PACKED'].includes(o.status)).length,
        deliveredOrders: orders.filter((o) => o.status === 'DELIVERED').length,
        cancelledOrders: orders.filter((o) => o.status === 'CANCELLED').length,
        totalCustomers,
        newCustomers,
        totalProducts,
        lowStockCount: lowStock.length,
        outOfStockCount: outOfStock.length,
        refundsTotal: Number(refundsAgg._sum.amount || 0),
        refundsCount: refundsAgg._count.id,
        averageOrderValue: orders.length > 0 ? Number((totalRevenue / orders.length).toFixed(2)) : 0,
        paymentSuccessRate:
          paymentAttemptsTotal > 0
            ? Number(((paymentAttemptsSuccess / paymentAttemptsTotal) * 100).toFixed(1))
            : 100,
      },
      salesSeries: Array.from(salesByDayMap.values()).sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
      bestSelling,
      lowStockProducts: lowStock.slice(0, 10),
      outOfStockProducts: outOfStock.slice(0, 10),
      recentActivity: recentAudit,
      topSearchQueries: searchLogs.map((s) => ({
        query: s.query,
        count: s._count.query,
      })),
    };
  }

  async getReportsAnalytics(params?: { days?: number; from?: string; to?: string }) {
    const until = params?.to ? new Date(`${params.to}T23:59:59.999Z`) : new Date();
    const days = params?.days && Number.isFinite(params.days) ? Math.max(1, Math.min(365, params.days)) : 30;
    const since = params?.from
      ? new Date(`${params.from}T00:00:00.000Z`)
      : new Date(until.getTime() - days * 24 * 60 * 60 * 1000);

    if (Number.isNaN(since.getTime()) || Number.isNaN(until.getTime()) || since > until) {
      throw new BadRequestException('Invalid report date range: ensure from <= to');
    }

    const [orders, paymentAttempts, refunds, shipments, totalCustomers, newCustomers, allPaidUserOrders] =
      await Promise.all([
        this.prisma.order.findMany({
          where: { placedAt: { gte: since, lte: until } },
          select: {
            id: true,
            userId: true,
            orderNumber: true,
            status: true,
            paymentStatus: true,
            countryCode: true,
            currencyCode: true,
            exchangeRate: true,
            taxAmount: true,
            shippingAmount: true,
            totalAmount: true,
            placedAt: true,
            items: {
              select: {
                sku: true,
                productName: true,
                quantity: true,
                totalAmount: true,
              },
            },
          },
          orderBy: { placedAt: 'asc' },
        }),
        this.prisma.paymentAttempt.findMany({
          where: { createdAt: { gte: since, lte: until } },
          select: { status: true, gatewayCode: true, amount: true },
        }),
        this.prisma.refund.findMany({
          where: { createdAt: { gte: since, lte: until } },
          select: {
            status: true,
            amount: true,
            order: { select: { exchangeRate: true } },
          },
        }),
        this.prisma.shipment.findMany({
          where: { createdAt: { gte: since, lte: until } },
          select: { status: true, carrierCode: true },
        }),
        this.prisma.user.count(),
        this.prisma.user.count({ where: { createdAt: { gte: since, lte: until } } }),
        this.prisma.order.groupBy({
          by: ['userId'],
          where: { paymentStatus: { not: 'FAILED' } },
          _count: { id: true },
        }),
      ]);

    const toInr = (val: unknown, exRate: unknown) => {
      const r = Number(exRate);
      return Number(val || 0) / (Number.isFinite(r) && r > 0 ? r : 1);
    };

    const paidOrders = orders.filter((o) => o.paymentStatus !== 'FAILED');
    const grossRevenue = Number(
      paidOrders.reduce((s, o) => s + toInr(o.totalAmount, o.exchangeRate), 0).toFixed(2),
    );
    const taxCollected = Number(
      paidOrders.reduce((s, o) => s + toInr(o.taxAmount, o.exchangeRate), 0).toFixed(2),
    );
    const shippingCollected = Number(
      paidOrders.reduce((s, o) => s + toInr(o.shippingAmount, o.exchangeRate), 0).toFixed(2),
    );

    const processedRefunds = refunds.filter((r) => r.status === 'PROCESSED');
    const processedRefundTotal = Number(
      processedRefunds
        .reduce((s, r) => s + toInr(r.amount, r.order?.exchangeRate), 0)
        .toFixed(2),
    );
    const pendingRefundCount = refunds.filter((r) => r.status !== 'PROCESSED' && r.status !== 'REJECTED').length;

    const statusCounts: Record<string, number> = {};
    for (const o of orders) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
    }

    const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
    const countryMap = new Map<
      string,
      { countryCode: string; orders: number; revenue: number; taxAmount: number; shippingAmount: number }
    >();
    const productMap = new Map<
      string,
      { sku: string; productName: string; unitsSold: number; revenue: number }
    >();

    for (const o of paidOrders) {
      const oTotalInr = toInr(o.totalAmount, o.exchangeRate);
      const oTaxInr = toInr(o.taxAmount, o.exchangeRate);
      const oShipInr = toInr(o.shippingAmount, o.exchangeRate);

      const day = o.placedAt.toISOString().slice(0, 10);
      const d = dailyMap.get(day) || { date: day, revenue: 0, orders: 0 };
      d.revenue = Number((d.revenue + oTotalInr).toFixed(2));
      d.orders += 1;
      dailyMap.set(day, d);

      const c = countryMap.get(o.countryCode) || {
        countryCode: o.countryCode,
        orders: 0,
        revenue: 0,
        taxAmount: 0,
        shippingAmount: 0,
      };
      c.orders += 1;
      c.revenue = Number((c.revenue + oTotalInr).toFixed(2));
      c.taxAmount = Number((c.taxAmount + oTaxInr).toFixed(2));
      c.shippingAmount = Number((c.shippingAmount + oShipInr).toFixed(2));
      countryMap.set(o.countryCode, c);

      for (const it of o.items) {
        const p = productMap.get(it.sku) || {
          sku: it.sku,
          productName: it.productName,
          unitsSold: 0,
          revenue: 0,
        };
        p.unitsSold += it.quantity;
        p.revenue = Number((p.revenue + toInr(it.totalAmount, o.exchangeRate)).toFixed(2));
        productMap.set(it.sku, p);
      }
    }

    const totalAttempts = paymentAttempts.length;
    const verifiedAttempts = paymentAttempts.filter((a) => a.status === 'VERIFIED').length;
    const failedAttempts = paymentAttempts.filter((a) => a.status === 'FAILED').length;
    const pendingAttempts = totalAttempts - verifiedAttempts - failedAttempts;

    const carrierCounts: Record<string, number> = {};
    for (const s of shipments) {
      carrierCounts[s.carrierCode] = (carrierCounts[s.carrierCode] || 0) + 1;
    }

    const activeBuyersInPeriod = new Set(paidOrders.map((o) => o.userId)).size;
    const repeatBuyersAllTime = allPaidUserOrders.filter((u) => u._count.id >= 2).length;

    return {
      range: {
        from: since.toISOString().slice(0, 10),
        to: until.toISOString().slice(0, 10),
        days,
      },
      revenueOverview: {
        grossRevenue,
        netRevenueAfterRefunds: Number(Math.max(0, grossRevenue - processedRefundTotal).toFixed(2)),
        taxCollected,
        shippingCollected,
        averageOrderValue:
          paidOrders.length > 0 ? Number((grossRevenue / paidOrders.length).toFixed(2)) : 0,
      },
      orderOverview: {
        totalOrders: orders.length,
        paidOrdersCount: paidOrders.length,
        byStatus: statusCounts,
      },
      paymentBreakdown: {
        totalAttempts,
        verifiedCount: verifiedAttempts,
        failedCount: failedAttempts,
        pendingCount: pendingAttempts,
        successRatePct:
          totalAttempts > 0 ? Number(((verifiedAttempts / totalAttempts) * 100).toFixed(1)) : null,
      },
      refundAnalysis: {
        totalRefundRecords: refunds.length,
        processedCount: processedRefunds.length,
        processedTotal: processedRefundTotal,
        pendingCount: pendingRefundCount,
      },
      shippingPerformance: {
        totalShipments: shipments.length,
        deliveredCount: shipments.filter((s) => s.status === 'DELIVERED').length,
        inTransitCount: shipments.filter((s) => ['LABEL_CREATED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(s.status)).length,
        exceptionOrRtoCount: shipments.filter((s) => ['EXCEPTION', 'RTO'].includes(s.status)).length,
        byCarrier: carrierCounts,
      },
      customerMetrics: {
        totalCustomers,
        newCustomersInPeriod: newCustomers,
        activeBuyersInPeriod,
        repeatBuyersAllTime,
        conversionRateAvailable: false,
      },
      countrySales: Array.from(countryMap.values()).sort((a, b) => b.revenue - a.revenue),
      productPerformance: Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue),
      dailySeries: Array.from(dailyMap.values()),
    };
  }

  // ==================== STAFF & RBAC ====================

  async listStaffAndRoles() {
    const [staff, roles, permissions, overrideLogs] = await Promise.all([
      this.prisma.adminUser.findMany({
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          mfaEnabled: true,
          lastLoginAt: true,
          createdAt: true,
          roles: {
            include: {
              role: {
                include: {
                  permissions: { include: { permission: true } },
                },
              },
            },
          },
          permissionOverrides: {
            include: { permission: true },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.role.findMany({
        include: {
          permissions: { include: { permission: true } },
          _count: { select: { users: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.permission.findMany({ orderBy: { key: 'asc' } }),
      this.prisma.auditLog.findMany({
        where: { resource: 'permission_overrides' },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    const enrichedStaff = staff.map((s) => {
      const roleSlugs = s.roles.map((r) => r.role.slug);
      const isSuperAdmin = roleSlugs.includes('SUPER_ADMIN');
      const inheritedSet = new Set<string>();
      for (const r of s.roles) {
        for (const rp of r.role.permissions) {
          inheritedSet.add(rp.permission.key);
        }
      }
      const effectiveSet = new Set<string>(inheritedSet);
      for (const ov of s.permissionOverrides) {
        if (ov.allow) effectiveSet.add(ov.permission.key);
        else effectiveSet.delete(ov.permission.key);
      }
      const userAudit = overrideLogs.filter((l) => l.resourceId === s.id).slice(0, 10);
      return {
        ...s,
        isSuperAdmin,
        inheritedPermissionKeys: Array.from(inheritedSet).sort(),
        effectivePermissionKeys: Array.from(effectiveSet).sort(),
        overrideHistory: userAudit,
      };
    });

    return { staff: enrichedStaff, roles, permissions };
  }

  async setStaffPermissionOverride(
    actor: { adminUserId: string; email: string; roles: string[]; permissions: string[] },
    targetAdminId: string,
    body: { permissionId: string; allow: boolean; reason?: string },
  ) {
    if (actor.adminUserId === targetAdminId) {
      throw new ForbiddenException('Staff members cannot modify their own permission overrides');
    }
    const [target, perm] = await Promise.all([
      this.prisma.adminUser.findUnique({
        where: { id: targetAdminId },
        include: { roles: { include: { role: true } } },
      }),
      this.prisma.permission.findUnique({ where: { id: body.permissionId } }),
    ]);
    if (!target) throw new NotFoundException('Staff member not found');
    if (!perm) throw new NotFoundException('Permission not found');

    const actorIsSuper = actor.roles.includes('SUPER_ADMIN');
    const targetIsSuper = target.roles.some((r) => r.role.slug === 'SUPER_ADMIN');
    if (targetIsSuper && !actorIsSuper) {
      throw new ForbiddenException('Only a Super Admin can modify permissions for a Super Admin user');
    }
    if (!actorIsSuper && !actor.permissions.includes(perm.key)) {
      throw new ForbiddenException(
        `Cannot manage permission ${perm.key} outside your own authorized scope`,
      );
    }

    const before = await this.prisma.permissionOverride.findUnique({
      where: { adminUserId_permissionId: { adminUserId: targetAdminId, permissionId: perm.id } },
    });

    const saved = await this.prisma.permissionOverride.upsert({
      where: { adminUserId_permissionId: { adminUserId: targetAdminId, permissionId: perm.id } },
      update: {
        allow: Boolean(body.allow),
        reason: body.reason?.trim() || null,
      },
      create: {
        adminUserId: targetAdminId,
        permissionId: perm.id,
        allow: Boolean(body.allow),
        reason: body.reason?.trim() || null,
      },
      include: { permission: true },
    });

    await this.audit.log({
      adminUserId: actor.adminUserId,
      actorEmail: actor.email,
      action: body.allow ? 'PERMISSION_OVERRIDE_GRANT' : 'PERMISSION_OVERRIDE_DENY',
      resource: 'permission_overrides',
      resourceId: targetAdminId,
      beforeData: before ? { permissionKey: perm.key, allow: before.allow, reason: before.reason } : null,
      afterData: { permissionKey: perm.key, allow: saved.allow, reason: saved.reason, targetEmail: target.email },
    });

    return saved;
  }

  async removeStaffPermissionOverride(
    actor: { adminUserId: string; email: string; roles: string[]; permissions: string[] },
    targetAdminId: string,
    permissionId: string,
  ) {
    if (actor.adminUserId === targetAdminId) {
      throw new ForbiddenException('Staff members cannot remove their own permission overrides');
    }
    const [target, perm, existing] = await Promise.all([
      this.prisma.adminUser.findUnique({
        where: { id: targetAdminId },
        include: { roles: { include: { role: true } } },
      }),
      this.prisma.permission.findUnique({ where: { id: permissionId } }),
      this.prisma.permissionOverride.findUnique({
        where: { adminUserId_permissionId: { adminUserId: targetAdminId, permissionId } },
      }),
    ]);
    if (!target) throw new NotFoundException('Staff member not found');
    if (!perm || !existing) throw new NotFoundException('Permission override not found');

    const actorIsSuper = actor.roles.includes('SUPER_ADMIN');
    const targetIsSuper = target.roles.some((r) => r.role.slug === 'SUPER_ADMIN');
    if (targetIsSuper && !actorIsSuper) {
      throw new ForbiddenException('Only a Super Admin can modify permissions for a Super Admin user');
    }
    if (!actorIsSuper && !actor.permissions.includes(perm.key)) {
      throw new ForbiddenException(
        `Cannot remove override for permission ${perm.key} outside your own authorized scope`,
      );
    }

    await this.prisma.permissionOverride.delete({
      where: { adminUserId_permissionId: { adminUserId: targetAdminId, permissionId } },
    });

    await this.audit.log({
      adminUserId: actor.adminUserId,
      actorEmail: actor.email,
      action: 'PERMISSION_OVERRIDE_REMOVED',
      resource: 'permission_overrides',
      resourceId: targetAdminId,
      beforeData: { permissionKey: perm.key, allow: existing.allow, reason: existing.reason },
      afterData: { permissionKey: perm.key, removed: true, targetEmail: target.email },
    });

    return { deleted: true, permissionId };
  }

  async createStaffMember(
    adminId: string,
    actorEmail: string,
    body: { email: string; fullName: string; password: string; roleId: string },
  ) {
    const passwordHash = await this.crypto.hashPassword(body.password);
    const created = await this.prisma.adminUser.create({
      data: {
        email: body.email.trim().toLowerCase(),
        fullName: body.fullName.trim(),
        passwordHash,
        isActive: true,
        roles: { create: { roleId: body.roleId } },
      },
      select: { id: true, email: true, fullName: true, isActive: true },
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'STAFF_CREATE',
      resource: 'admin_users',
      resourceId: created.id,
      afterData: { email: created.email, roleId: body.roleId },
    });

    return created;
  }

  async updateRolePermissions(
    adminId: string,
    actorEmail: string,
    roleId: string,
    permissionIds: string[],
  ) {
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      this.prisma.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId, permissionId })),
      }),
    ]);

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'ROLE_PERMISSIONS_UPDATE',
      resource: 'roles',
      resourceId: roleId,
      afterData: { permissionCount: permissionIds.length },
    });

    return this.prisma.role.findUnique({
      where: { id: roleId },
      include: { permissions: { include: { permission: true } } },
    });
  }

  // ==================== INTEGRATIONS CENTRE ====================

  async listIntegrations() {
    const integrations = await this.prisma.integration.findMany({
      include: {
        credentials: {
          select: { id: true, keyName: true, maskedPreview: true, updatedAt: true },
        },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    const webhooks = await this.prisma.webhookEndpoint.findMany({
      include: { _count: { select: { deliveries: true } } },
    });
    const [webhookDeliveries, inboundWebhooks] = await Promise.all([
      this.prisma.webhookDelivery.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: { endpoint: { select: { name: true, url: true } } },
      }),
      this.prisma.inboundWebhookEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);
    const safeIntegrations = integrations.map((integ) => {
      const cfg = { ...((integ.config as Record<string, any> | null) || {}) };
      delete cfg.cachedTokenEncrypted;
      delete cfg.cachedTokenHash;
      delete cfg.cachedTokenExpiresAt;
      return { ...integ, config: cfg };
    });
    return { integrations: safeIntegrations, webhooks, webhookDeliveries, inboundWebhooks };
  }

  async saveIntegrationCredentials(
    adminId: string,
    actorEmail: string,
    code: string,
    body: { credentials: Record<string, string>; config?: Record<string, any> },
  ) {
    const integration = await this.prisma.integration.findUnique({
      where: { code: code.toUpperCase() },
    });
    if (!integration) throw new NotFoundException('Integration not found');

    for (const [keyName, rawVal] of Object.entries(body.credentials || {})) {
      if (!rawVal || rawVal.trim().length === 0) continue;
      await this.prisma.integrationCredential.upsert({
        where: {
          integrationId_keyName: { integrationId: integration.id, keyName },
        },
        update: {
          encryptedVal: this.crypto.encryptSecret(rawVal.trim()),
          maskedPreview: this.crypto.maskSecret(rawVal.trim()),
        },
        create: {
          integrationId: integration.id,
          keyName,
          encryptedVal: this.crypto.encryptSecret(rawVal.trim()),
          maskedPreview: this.crypto.maskSecret(rawVal.trim()),
        },
      });
    }

    const existingCfg = { ...((integration.config as Record<string, any> | null) || {}) };
    delete existingCfg.cachedTokenEncrypted;
    delete existingCfg.cachedTokenHash;
    delete existingCfg.cachedTokenExpiresAt;

    const updated = await this.prisma.integration.update({
      where: { id: integration.id },
      data: {
        config: body.config ?? existingCfg,
        status: 'CREDENTIALS_SAVED',
        lastError: null,
      },
      include: {
        credentials: { select: { keyName: true, maskedPreview: true } },
      },
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'INTEGRATION_CREDENTIALS_UPDATED',
      resource: 'integrations',
      resourceId: integration.id,
    });

    return updated;
  }

  async testAndToggleIntegration(code: string, enable: boolean) {
    const integration = await this.prisma.integration.findUnique({
      where: { code: code.toUpperCase() },
      include: { credentials: true },
    });
    if (!integration) throw new NotFoundException('Integration not found');

    if (enable && integration.credentials.length === 0) {
      throw new BadRequestException(
        `Cannot activate ${integration.name}: credentials are pending. Supply and test authorized credentials first.`,
      );
    }

    if (enable && integration.code === 'RAZORPAY') {
      const apiKeyCred = integration.credentials.find((c) => c.keyName === 'apiKey');
      const apiSecretCred = integration.credentials.find((c) => c.keyName === 'apiSecret');
      const keyId = apiKeyCred ? this.crypto.decryptSecret(apiKeyCred.encryptedVal).trim() : '';
      const keySecret = apiSecretCred
        ? this.crypto.decryptSecret(apiSecretCred.encryptedVal).trim()
        : '';

      if (!keyId || !keySecret) {
        throw new BadRequestException(
          'Razorpay requires both Key ID (apiKey) and Key Secret (apiSecret).',
        );
      }
      if (!keyId.startsWith('rzp_test_') && !keyId.startsWith('rzp_live_')) {
        throw new BadRequestException(
          'Invalid Razorpay Key ID format (must start with rzp_test_ or rzp_live_).',
        );
      }

      const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
      let rzpOk = false;
      let rzpReason = '';
      try {
        const res = await fetch('https://api.razorpay.com/v1/orders?count=1', {
          method: 'GET',
          headers: { Authorization: authHeader },
        });
        if (res.ok) {
          rzpOk = true;
        } else {
          const errJson: any = await res.json().catch(() => null);
          rzpReason =
            errJson?.error?.description || `Razorpay API returned HTTP ${res.status}`;
        }
      } catch (err: any) {
        rzpReason = err?.message || 'Unable to reach Razorpay API';
      }

      if (!rzpOk) {
        await this.prisma.integration.update({
          where: { id: integration.id },
          data: {
            isEnabled: false,
            status: 'ERROR',
            lastTestedAt: new Date(),
            lastError: rzpReason,
          },
        });
        throw new BadRequestException(`Razorpay connection test failed: ${rzpReason}`);
      }

      await this.prisma.paymentGateway
        .updateMany({
          where: { code: 'RAZORPAY' },
          data: { isActive: true },
        })
        .catch(() => undefined);
    }

    if (enable && integration.code === 'SHIPROCKET') {
      const apiKeyCred = integration.credentials.find((c) => c.keyName === 'apiKey');
      const apiSecretCred = integration.credentials.find((c) => c.keyName === 'apiSecret');
      const pickupCred = integration.credentials.find((c) => c.keyName === 'pickupLocation');
      const email = apiKeyCred ? this.crypto.decryptSecret(apiKeyCred.encryptedVal).trim() : '';
      const password = apiSecretCred
        ? this.crypto.decryptSecret(apiSecretCred.encryptedVal).trim()
        : '';

      if (!email || !password) {
        throw new BadRequestException(
          'Shiprocket requires both API User Email (apiKey) and API User Password (apiSecret).',
        );
      }

      try {
        const testRes = await this.shiprocket.testConnectionWithCreds({ email, password });
        const customPickup = pickupCred
          ? this.crypto.decryptSecret(pickupCred.encryptedVal).trim()
          : '';
        const resolvedPickup =
          customPickup ||
          testRes.pickupLocations[0]?.name ||
          (integration.config as any)?.pickupLocation ||
          'Primary';

        await this.prisma.integration.update({
          where: { id: integration.id },
          data: {
            config: {
              ...((integration.config as Record<string, any> | null) || {}),
              pickupLocation: resolvedPickup,
              pickupLocations: testRes.pickupLocations,
            },
          },
        });

        await this.prisma.shippingCarrier
          .updateMany({
            where: { code: 'SHIPROCKET' },
            data: { isActive: true },
          })
          .catch(() => undefined);
      } catch (err: any) {
        await this.prisma.integration.update({
          where: { id: integration.id },
          data: {
            isEnabled: false,
            status: 'ERROR',
            lastTestedAt: new Date(),
            lastError: err?.message || 'Shiprocket connection test failed',
          },
        });
        throw new BadRequestException(
          err?.message || 'Shiprocket connection test failed',
        );
      }
    }

    return this.prisma.integration.update({
      where: { id: integration.id },
      data: {
        isEnabled: enable,
        status: enable ? 'CONNECTED' : 'DISCONNECTED',
        lastTestedAt: new Date(),
        lastError: null,
      },
    });
  }

  // ==================== SETTINGS, BACKUPS & SYSTEM HEALTH ====================

  async listSettings(search?: string) {
    return this.prisma.websiteSetting.findMany({
      where: search
        ? {
            OR: [
              { key: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
              { category: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: [{ category: 'asc' }, { key: 'asc' }],
    });
  }

  async updateSetting(
    adminId: string,
    actorEmail: string,
    key: string,
    value: unknown,
  ) {
    if (key === 'checkout.prepaid_only' && value !== true) {
      throw new BadRequestException(
        'Prepaid-only policy is locked by business rule. COD cannot be enabled.',
      );
    }

    const existing = await this.prisma.websiteSetting.findUnique({ where: { key } });
    if (!existing) throw new NotFoundException('Setting not found');

    const updated = await this.prisma.websiteSetting.update({
      where: { key },
      data: {
        previousVal: existing.value as any,
        value: value as any,
        updatedBy: actorEmail,
      },
    });

    await this.redis.del('cms:bootstrap');
    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'SETTING_UPDATE',
      resource: 'website_settings',
      resourceId: existing.id,
      beforeData: { key, value: existing.value },
      afterData: { key, value },
    });

    return updated;
  }

  private getBackupDir(): string {
    if (process.env.BACKUP_DIR) return path.resolve(process.env.BACKUP_DIR);
    // Anchor at workspace root whether started from repo root or apps/api
    const rootMarker = path.resolve(process.cwd(), 'data');
    if (fs.existsSync(path.resolve(process.cwd(), 'apps/api'))) {
      return path.join(rootMarker, 'backups');
    }
    return path.resolve(process.cwd(), '../../data/backups');
  }

  async createEncryptedBackup(adminId: string, actorEmail: string) {
    const backupDir = this.getBackupDir();
    fs.mkdirSync(backupDir, { recursive: true });

    const [products, categories, orders, users, settings, pages] =
      await Promise.all([
        this.prisma.product.findMany(),
        this.prisma.category.findMany(),
        this.prisma.order.findMany({ include: { items: true } }),
        this.prisma.user.findMany({
          select: { id: true, email: true, preferredCountry: true, createdAt: true },
        }),
        this.prisma.websiteSetting.findMany(),
        this.prisma.page.findMany({ include: { sections: true } }),
      ]);

    const snapshotJson = JSON.stringify({
      exportedAt: new Date().toISOString(),
      products,
      categories,
      orders,
      users,
      settings,
      pages,
    });

    const encryptedPayload = this.crypto.encryptSecret(snapshotJson);
    const checksum = crypto.createHash('sha256').update(encryptedPayload).digest('hex');
    const backupNumber = `BKP-${Date.now()}`;
    const filePath = path.join(backupDir, `${backupNumber}.enc.json`);
    fs.writeFileSync(filePath, encryptedPayload, 'utf8');

    const record = await this.prisma.backupRecord.create({
      data: {
        backupNumber,
        type: 'FULL',
        status: 'COMPLETED',
        sizeBytes: Buffer.byteLength(encryptedPayload, 'utf8'),
        encrypted: true,
        storagePath: filePath,
        checksum,
        createdBy: actorEmail,
      },
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'BACKUP_CREATED',
      resource: 'backup_records',
      resourceId: record.id,
      afterData: { backupNumber, checksum },
    });

    return record;
  }

  async getSystemHealth() {
    const dbStart = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - dbStart;

    const [auditCount, errorLogs, scheduledJobs, activeAdminSessions] =
      await Promise.all([
        this.prisma.auditLog.count(),
        this.prisma.systemLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
        this.prisma.scheduledJob.findMany(),
        this.prisma.adminSession.findMany({
          where: { revokedAt: null, expiresAt: { gt: new Date() } },
          include: { adminUser: { select: { email: true, fullName: true, mfaEnabled: true } } },
        }),
      ]);

    return {
      status: 'HEALTHY',
      uptimeSeconds: Math.round(process.uptime()),
      memoryUsageMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      database: { status: 'CONNECTED', latencyMs: dbLatencyMs },
      cache: { mode: this.redis.mode },
      prepaidOnlyMode: true,
      auditCount,
      errorLogs,
      scheduledJobs,
      activeAdminSessions,
    };
  }

  async rollbackSetting(adminId: string, actorEmail: string, key: string) {
    const existing = await this.prisma.websiteSetting.findUnique({ where: { key } });
    if (!existing || existing.previousVal === null) {
      throw new BadRequestException('No previous value recorded to rollback');
    }
    const updated = await this.prisma.websiteSetting.update({
      where: { key },
      data: {
        value: existing.previousVal as any,
        previousVal: existing.value as any,
        updatedBy: actorEmail,
      },
    });
    await this.redis.del('cms:bootstrap');
    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'SETTING_ROLLBACK',
      resource: 'website_settings',
      resourceId: existing.id,
      beforeData: { value: existing.value },
      afterData: { value: existing.previousVal },
    });
    return updated;
  }

  async verifyBackup(id: string) {
    const record = await this.prisma.backupRecord.findUnique({ where: { id } });
    if (!record) throw new NotFoundException('Backup record not found');
    if (!fs.existsSync(record.storagePath)) {
      return { valid: false, reason: 'Backup archive file missing on disk' };
    }
    const content = fs.readFileSync(record.storagePath, 'utf8');
    const actualChecksum = crypto.createHash('sha256').update(content).digest('hex');
    if (actualChecksum !== record.checksum) {
      return {
        valid: false,
        backupNumber: record.backupNumber,
        checksumMatch: false,
        reason: 'SHA-256 checksum mismatch',
      };
    }

    try {
      const decrypted = this.crypto.decryptSecret(content);
      const parsed = JSON.parse(decrypted) as {
        exportedAt?: string;
        products?: unknown[];
        categories?: unknown[];
        orders?: unknown[];
        users?: unknown[];
        settings?: unknown[];
        pages?: unknown[];
      };
      return {
        valid: true,
        backupNumber: record.backupNumber,
        checksumMatch: true,
        decryptedSuccessfully: true,
        exportedAt: parsed.exportedAt || null,
        counts: {
          products: Array.isArray(parsed.products) ? parsed.products.length : 0,
          categories: Array.isArray(parsed.categories) ? parsed.categories.length : 0,
          orders: Array.isArray(parsed.orders) ? parsed.orders.length : 0,
          users: Array.isArray(parsed.users) ? parsed.users.length : 0,
          settings: Array.isArray(parsed.settings) ? parsed.settings.length : 0,
          pages: Array.isArray(parsed.pages) ? parsed.pages.length : 0,
        },
      };
    } catch (err: any) {
      return {
        valid: false,
        backupNumber: record.backupNumber,
        checksumMatch: true,
        decryptedSuccessfully: false,
        reason: err?.message || 'Decryption or JSON validation failed',
      };
    }
  }

  async restoreBackup(
    adminId: string,
    actorEmail: string,
    id: string,
    mode: 'DRY_RUN' | 'RESTORE_CONFIG' = 'DRY_RUN',
  ) {
    const verification = await this.verifyBackup(id);
    if (!verification.valid) {
      throw new BadRequestException(verification.reason || 'Backup verification failed');
    }

    const record = await this.prisma.backupRecord.findUnique({ where: { id } });
    const content = fs.readFileSync(record!.storagePath, 'utf8');
    const snapshot = JSON.parse(this.crypto.decryptSecret(content)) as {
      exportedAt: string;
      settings?: Array<{ key: string; value: unknown }>;
    };

    let restoredSettingsCount = 0;
    if (mode === 'RESTORE_CONFIG' && Array.isArray(snapshot.settings)) {
      await this.prisma.$transaction(async (tx) => {
        for (const s of snapshot.settings!) {
          if (s.key === 'checkout.prepaid_only' && s.value !== true) continue;
          const res = await tx.websiteSetting.updateMany({
            where: { key: s.key },
            data: { value: s.value as any, updatedBy: actorEmail },
          });
          restoredSettingsCount += res.count;
        }
      });
      await this.redis.del('cms:bootstrap');
    }

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: mode === 'RESTORE_CONFIG' ? 'BACKUP_RESTORED' : 'BACKUP_RESTORE_DRY_RUN',
      resource: 'backup_records',
      resourceId: id,
      afterData: {
        backupNumber: record!.backupNumber,
        mode,
        restoredSettingsCount,
        counts: verification.counts,
      },
    });

    return {
      success: true,
      backupNumber: record!.backupNumber,
      mode,
      exportedAt: snapshot.exportedAt,
      counts: verification.counts,
      restoredSettingsCount,
    };
  }

  async createWebhookEndpoint(
    adminId: string,
    actorEmail: string,
    body: { name: string; url: string; events: string[]; secret?: string },
  ) {
    const rawSecret = body.secret?.trim() || `whsec_${this.crypto.randomToken(16)}`;
    const endpoint = await this.prisma.webhookEndpoint.create({
      data: {
        name: body.name,
        url: body.url,
        events: body.events,
        secretHash: this.crypto.sha256(rawSecret),
      },
    });
    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'WEBHOOK_CREATED',
      resource: 'webhook_endpoints',
      resourceId: endpoint.id,
    });
    return endpoint;
  }

  async runBackgroundJob(name: string) {
    let summary = 'Completed';
    if (name === 'release-expired-reservations') {
      const released = await this.inventory.releaseExpiredReservations();
      summary = `Released ${released} expired stock reservations`;
    } else if (name === 'detect-abandoned-carts') {
      const cutoff = new Date(Date.now() - 60 * 60 * 1000);
      const stale = await this.prisma.cart.findMany({
        where: { updatedAt: { lt: cutoff }, items: { some: {} } },
        include: { items: true, user: true },
      });
      let count = 0;
      for (const c of stale) {
        const exists = await this.prisma.abandonedCart.findFirst({ where: { cartId: c.id } });
        if (!exists) {
          const total = c.items.reduce((s, it) => s + Number(it.unitPrice) * it.quantity, 0);
          await this.prisma.abandonedCart.create({
            data: {
              cartId: c.id,
              userId: c.userId,
              email: c.user?.email || null,
              cartTotal: total,
              currencyCode: c.currencyCode,
            },
          });
          count += 1;
        }
      }
      summary = `Flagged ${count} newly abandoned carts`;
    }
    return this.prisma.scheduledJob.upsert({
      where: { name },
      update: { status: 'COMPLETED', lastRunAt: new Date(), lastResult: summary },
      create: { name, cron: '0 * * * *', status: 'COMPLETED', lastRunAt: new Date(), lastResult: summary },
    });
  }
}
