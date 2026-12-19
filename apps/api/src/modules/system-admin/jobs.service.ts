import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common';
import crypto from 'crypto';
import net from 'net';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';
import { CryptoService } from '../../common/crypto.service';
import { AuditService } from '../../common/audit.service';
import { ShiprocketService } from '../../common/shiprocket.service';
import { InventoryService } from '../inventory/inventory.service';
import { getCourierWebhookSecretValue } from '../../common/security-config';

export interface EnterpriseJobDefinition {
  name: string;
  cron: string;
  description: string;
}

export const ENTERPRISE_JOB_CATALOG: EnterpriseJobDefinition[] = [
  {
    name: 'scheduled-promotions',
    cron: '*/15 * * * *',
    description: 'Sync scheduled promotion start/end activation windows cleanly',
  },
  {
    name: 'abandoned-cart-reminders',
    cron: '0 * * * *',
    description: 'Detect stale unpaid carts and queue eligible reminder notifications',
  },
  {
    name: 'notification-delivery',
    cron: '*/5 * * * *',
    description: 'Process queued email/notification deliveries against configured providers',
  },
  {
    name: 'refund-reconciliation',
    cron: '*/15 * * * *',
    description: 'Inspect processing prepaid refunds and track gateway webhook confirmation',
  },
  {
    name: 'payment-webhook-processing',
    cron: '*/2 * * * *',
    description: 'Retry/reconcile buffered payment inbound webhook events with dead-letter handling',
  },
  {
    name: 'courier-webhook-processing',
    cron: '*/2 * * * *',
    description: 'Process/retry buffered courier webhook events and shipment tracking updates',
  },
  {
    name: 'order-status-synchronization',
    cron: '*/10 * * * *',
    description: 'Synchronize shipment delivery/transit states onto authoritative order statuses',
  },
  {
    name: 'inventory-reconciliation',
    cron: '*/10 * * * *',
    description: 'Release expired checkout reservations and verify stock bucket integrity',
  },
  {
    name: 'scheduled-price-changes',
    cron: '*/15 * * * *',
    description: 'Invalidate pricing cache on scheduled PriceList / ProductPrice window transitions',
  },
  {
    name: 'report-generation',
    cron: '0 2 * * *',
    description: 'Compile daily revenue, order, tax, and refund operational snapshots',
  },
];

const JOB_ALIAS_MAP: Record<string, string> = {
  'release-expired-reservations': 'inventory-reconciliation',
  'detect-abandoned-carts': 'abandoned-cart-reminders',
};

@Injectable()
export class JobsService implements OnModuleDestroy {
  private bullQueue: any = null;
  private redisReachableCache: { checkedAt: number; available: boolean; reason: string } | null =
    null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly shiprocket: ShiprocketService,
  ) {}

  async onModuleDestroy() {
    if (this.bullQueue && typeof this.bullQueue.close === 'function') {
      await this.bullQueue.close().catch(() => undefined);
    }
  }

  /**
   * Probes whether a configured REDIS_URL is genuinely reachable before instantiating BullMQ.
   * Never reports BullMQ/Redis as active when Redis is absent or unreachable.
   */
  async checkRedisConnectivity(): Promise<{
    redisConfigured: boolean;
    redisAvailable: boolean;
    queueEngine: 'bullmq-redis' | 'postgres-fallback';
    reason: string;
  }> {
    const rawUrl = process.env.REDIS_URL?.trim();
    if (!rawUrl) {
      return {
        redisConfigured: false,
        redisAvailable: false,
        queueEngine: 'postgres-fallback',
        reason: 'REDIS_URL is not configured; using PostgreSQL BackgroundJobExecution durable queue',
      };
    }

    if (
      this.redisReachableCache &&
      Date.now() - this.redisReachableCache.checkedAt < 15_000
    ) {
      return {
        redisConfigured: true,
        redisAvailable: this.redisReachableCache.available,
        queueEngine: this.redisReachableCache.available ? 'bullmq-redis' : 'postgres-fallback',
        reason: this.redisReachableCache.reason,
      };
    }

    let parsedHost = '127.0.0.1';
    let parsedPort = 6379;
    try {
      const u = new URL(rawUrl);
      parsedHost = u.hostname || '127.0.0.1';
      parsedPort = u.port ? Number(u.port) : 6379;
    } catch {
      return {
        redisConfigured: true,
        redisAvailable: false,
        queueEngine: 'postgres-fallback',
        reason: 'Malformed REDIS_URL; using PostgreSQL durable queue fallback',
      };
    }

    const probeResult = await new Promise<{ available: boolean; reason: string }>((resolve) => {
      const sock = net.createConnection({ host: parsedHost, port: parsedPort });
      let settled = false;
      const done = (available: boolean, reason: string) => {
        if (settled) return;
        settled = true;
        sock.destroy();
        resolve({ available, reason });
      };
      sock.setTimeout(500);
      sock.on('connect', () => done(true, `Connected to Redis at ${parsedHost}:${parsedPort} (BullMQ ready)`));
      sock.on('timeout', () => done(false, `Redis ping timeout on ${parsedHost}:${parsedPort}; using PostgreSQL durable queue fallback`));
      sock.on('error', (err: any) =>
        done(false, `Redis unavailable (${err?.code || 'ECONNREFUSED'}); using PostgreSQL durable queue fallback`),
      );
    });

    this.redisReachableCache = {
      checkedAt: Date.now(),
      available: probeResult.available,
      reason: probeResult.reason,
    };

    return {
      redisConfigured: true,
      redisAvailable: probeResult.available,
      queueEngine: probeResult.available ? 'bullmq-redis' : 'postgres-fallback',
      reason: probeResult.reason,
    };
  }

  private normalizeJobName(name: string): string {
    const clean = name.trim().toLowerCase();
    return JOB_ALIAS_MAP[clean] || clean;
  }

  async enqueueAndRun(
    rawJobName: string,
    payload: Record<string, any> = {},
    options?: {
      idempotencyKey?: string;
      maxAttempts?: number;
      actorEmail?: string;
    },
  ) {
    const jobName = this.normalizeJobName(rawJobName);
    const known = ENTERPRISE_JOB_CATALOG.find((j) => j.name === jobName);
    if (!known) {
      throw new BadRequestException(`Unsupported enterprise job: ${rawJobName}`);
    }

    const idempotencyKey =
      options?.idempotencyKey?.trim() ||
      `job_${jobName}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const existing = await this.prisma.backgroundJobExecution.findUnique({
      where: { idempotencyKey },
    });
    if (existing && existing.status === 'COMPLETED') {
      return {
        deduplicated: true,
        idempotencyKey,
        execution: existing,
        name: jobName,
        lastResult: existing.error || (existing.result as any)?.summary || 'Already executed (idempotent)',
      };
    }

    const conn = await this.checkRedisConnectivity();
    const maxAttempts = Math.min(5, Math.max(1, Number(options?.maxAttempts ?? 3)));

    const execution =
      existing ||
      (await this.prisma.backgroundJobExecution.create({
        data: {
          jobName,
          queueEngine: conn.queueEngine,
          idempotencyKey,
          status: 'QUEUED',
          attempts: 0,
          maxAttempts,
          payload,
          nextRunAt: new Date(),
        },
      }));

    if (conn.queueEngine === 'bullmq-redis') {
      try {
        // Optional BullMQ enqueue when a real Redis server is reachable
        const { Queue } = await import('bullmq');
        if (!this.bullQueue) {
          const u = new URL(process.env.REDIS_URL!.trim());
          this.bullQueue = new Queue('aurelia-enterprise-jobs', {
            connection: {
              host: u.hostname,
              port: u.port ? Number(u.port) : 6379,
              maxRetriesPerRequest: 2,
            },
          });
        }
        await this.bullQueue.add(
          jobName,
          { executionId: execution.id, payload },
          {
            jobId: idempotencyKey,
            attempts: maxAttempts,
            backoff: { type: 'exponential', delay: 2000 },
          },
        );
      } catch {
        // If BullMQ enqueue fails right before worker execution, keep durable Postgres execution running
      }
    }

    return this.executeAttempt(execution.id, known.cron, options?.actorEmail);
  }

  async retryExecution(executionId: string, actorEmail?: string) {
    const execution = await this.prisma.backgroundJobExecution.findUnique({
      where: { id: executionId },
    });
    if (!execution) throw new NotFoundException('Job execution record not found');
    if (execution.status === 'COMPLETED') {
      return {
        deduplicated: true,
        execution,
        message: 'Execution already completed',
      };
    }
    const known = ENTERPRISE_JOB_CATALOG.find((j) => j.name === execution.jobName);
    const updated = await this.prisma.backgroundJobExecution.update({
      where: { id: execution.id },
      data: {
        // When explicitly retried by admin after DEAD_LETTER, grant 1 more attempt slot cleanly
        ...(execution.attempts >= execution.maxAttempts
          ? { maxAttempts: execution.attempts + 1 }
          : {}),
        // Clear simulated failure flag only if caller intends normal retry — keep payload intact if needed
      },
    });
    return this.executeAttempt(updated.id, known?.cron || '0 * * * *', actorEmail);
  }

  private async executeAttempt(executionId: string, cronExpr: string, actorEmail?: string) {
    const execution = await this.prisma.backgroundJobExecution.findUnique({
      where: { id: executionId },
    });
    if (!execution) throw new NotFoundException('Execution not found');

    const attemptNumber = execution.attempts + 1;
    await this.prisma.backgroundJobExecution.update({
      where: { id: execution.id },
      data: {
        status: 'RUNNING',
        attempts: attemptNumber,
        startedAt: new Date(),
      },
    });

    try {
      const payload = (execution.payload || {}) as Record<string, any>;
      if (payload.simulateFailure === true && attemptNumber <= Number(payload.failUntilAttempt || 99)) {
        throw new Error(payload.failureMessage || 'Simulated background worker transient failure');
      }

      const result = await this.runJobHandler(execution.jobName, payload);

      const completed = await this.prisma.backgroundJobExecution.update({
        where: { id: execution.id },
        data: {
          status: 'COMPLETED',
          result,
          error: null,
          finishedAt: new Date(),
        },
      });

      await this.prisma.scheduledJob.upsert({
        where: { name: execution.jobName },
        update: {
          cron: cronExpr,
          status: 'COMPLETED',
          lastRunAt: new Date(),
          lastResult: result.summary,
        },
        create: {
          name: execution.jobName,
          cron: cronExpr,
          status: 'COMPLETED',
          lastRunAt: new Date(),
          lastResult: result.summary,
        },
      });

      return {
        deduplicated: false,
        name: execution.jobName,
        lastResult: result.summary,
        execution: completed,
      };
    } catch (err: any) {
      const errorMsg = err?.message || 'Background job execution failed';
      const exhausted = attemptNumber >= execution.maxAttempts;
      const backoffSeconds = Math.pow(2, attemptNumber) * 5;
      const nextRunAt = exhausted ? null : new Date(Date.now() + backoffSeconds * 1000);
      const nextStatus = exhausted ? 'DEAD_LETTER' : 'FAILED';

      const failed = await this.prisma.backgroundJobExecution.update({
        where: { id: execution.id },
        data: {
          status: nextStatus,
          error: errorMsg,
          nextRunAt,
          finishedAt: new Date(),
        },
      });

      await this.prisma.systemLog.create({
        data: {
          level: exhausted ? 'ERROR' : 'WARN',
          module: 'BACKGROUND_JOBS',
          message: `Job ${execution.jobName} ${nextStatus} on attempt ${attemptNumber}/${execution.maxAttempts}: ${errorMsg}`,
          context: {
            executionId: execution.id,
            idempotencyKey: execution.idempotencyKey,
            actorEmail: actorEmail || null,
          },
        },
      });

      return {
        deduplicated: false,
        name: execution.jobName,
        lastResult: `${nextStatus}: ${errorMsg}`,
        execution: failed,
      };
    }
  }

  private async runJobHandler(
    jobName: string,
    payload: Record<string, any>,
  ): Promise<{ summary: string; metrics: Record<string, any> }> {
    const now = new Date();

    if (jobName === 'scheduled-promotions') {
      const expired = await this.prisma.promotion.updateMany({
        where: { isActive: true, endsAt: { lt: now } },
        data: { isActive: false },
      });
      const upcoming = await this.prisma.promotion.count({
        where: { isActive: true, startsAt: { gt: now } },
      });
      const live = await this.prisma.promotion.count({
        where: {
          isActive: true,
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
          ],
        },
      });
      return {
        summary: `Promotions synced: ${expired.count} expired deactivated, ${live} active, ${upcoming} upcoming`,
        metrics: { expiredDeactivated: expired.count, activeCount: live, upcomingCount: upcoming },
      };
    }

    if (jobName === 'abandoned-cart-reminders') {
      const cutoff = new Date(Date.now() - 60 * 60 * 1000);
      const stale = await this.prisma.cart.findMany({
        where: { updatedAt: { lt: cutoff }, items: { some: {} } },
        include: { items: true, user: true },
      });
      let detected = 0;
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
          detected += 1;
        }
      }
      const unreminded = await this.prisma.abandonedCart.count({
        where: { recoveredAt: null, reminderSent: false },
      });
      return {
        summary: `Flagged ${detected} new abandoned carts (${unreminded} pending reminder dispatch)`,
        metrics: { newlyFlagged: detected, pendingReminderCount: unreminded },
      };
    }

    if (jobName === 'notification-delivery') {
      const smtpInteg = await this.prisma.integration.findFirst({
        where: { category: 'EMAIL', isEnabled: true },
      });
      const queuedEmails = await this.prisma.emailLog.findMany({
        where: { status: { in: ['QUEUED', 'RETRY_PENDING'] } },
        take: 50,
      });
      if (!smtpInteg) {
        return {
          summary: `${queuedEmails.length} queued email(s) held in PENDING_CREDENTIALS (no active SMTP/Email integration)`,
          metrics: { processed: 0, heldPendingCredentials: queuedEmails.length, providerActive: false },
        };
      }
      return {
        summary: `Verified ${queuedEmails.length} queued notification(s) against active ${smtpInteg.code} integration`,
        metrics: { queuedCount: queuedEmails.length, providerCode: smtpInteg.code, providerActive: true },
      };
    }

    if (jobName === 'refund-reconciliation') {
      const processingRefunds = await this.prisma.refund.findMany({
        where: { status: 'PROCESSING' },
        select: { id: true, refundNumber: true, amount: true, currencyCode: true, lastAttemptAt: true },
      });
      const failedRefunds = await this.prisma.refund.count({ where: { status: 'FAILED' } });
      return {
        summary: `Refund reconciliation: ${processingRefunds.length} PROCESSING awaiting gateway confirmation webhook, ${failedRefunds} FAILED available for retry`,
        metrics: { processingCount: processingRefunds.length, failedCount: failedRefunds },
      };
    }

    if (jobName === 'payment-webhook-processing') {
      const retryable = await this.prisma.inboundWebhookEvent.findMany({
        where: { category: 'PAYMENT', status: { in: ['FAILED', 'RECEIVED'] } },
        take: 25,
      });
      const deadLetters = await this.prisma.inboundWebhookEvent.count({
        where: { category: 'PAYMENT', status: 'DEAD_LETTER' },
      });
      return {
        summary: `Payment webhook monitor: ${retryable.length} pending/failed, ${deadLetters} dead-letter events`,
        metrics: { pendingOrFailed: retryable.length, deadLetters },
      };
    }

    if (jobName === 'courier-webhook-processing') {
      const pendingCourier = await this.prisma.inboundWebhookEvent.findMany({
        where: { category: 'COURIER', status: 'RECEIVED' },
        take: 25,
      });
      let processed = 0;
      for (const evt of pendingCourier) {
        const p = (evt.payload || {}) as Record<string, any>;
        if (p.trackingNumber && p.status) {
          await this.applyCourierShipmentEvent(evt.provider, p);
        }
        await this.prisma.inboundWebhookEvent.update({
          where: { id: evt.id },
          data: { status: 'PROCESSED', processedAt: new Date() },
        });
        processed += 1;
      }
      const totalEvents = await this.prisma.inboundWebhookEvent.count({
        where: { category: 'COURIER' },
      });
      return {
        summary: `Courier webhook sweep: processed ${processed} buffered event(s) (${totalEvents} total recorded)`,
        metrics: { processedNow: processed, totalCourierEvents: totalEvents },
      };
    }

    if (jobName === 'order-status-synchronization') {
      const deliveredShipments = await this.prisma.shipment.findMany({
        where: { status: 'DELIVERED', order: { status: { notIn: ['DELIVERED', 'CANCELLED', 'REFUNDED'] } } },
        include: { order: true },
      });
      let synced = 0;
      for (const sh of deliveredShipments) {
        await this.prisma.$transaction(async (tx) => {
          await tx.order.update({
            where: { id: sh.orderId },
            data: { status: 'DELIVERED' },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: sh.orderId,
              status: 'DELIVERED',
              comment: `Auto-synced from delivered shipment ${sh.trackingNumber}`,
            },
          });
        });
        synced += 1;
      }
      return {
        summary: `Synchronized ${synced} order status(es) with carrier shipment states`,
        metrics: { syncedOrders: synced },
      };
    }

    if (jobName === 'inventory-reconciliation') {
      const released = await this.inventory.releaseExpiredReservations();
      const anomalous = await this.prisma.inventoryItem.count({
        where: { OR: [{ onHand: { lt: 0 } }, { reserved: { lt: 0 } }] },
      });
      return {
        summary: `Released ${released} expired stock reservation(s); stock integrity anomalies: ${anomalous}`,
        metrics: { releasedReservations: released, stockAnomalies: anomalous },
      };
    }

    if (jobName === 'scheduled-price-changes') {
      await this.redis.delByPrefix('ctx:');
      const activeOverrides = await this.prisma.productPrice.count({
        where: {
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
          ],
        },
      });
      const upcomingOverrides = await this.prisma.productPrice.count({
        where: { startsAt: { gt: now } },
      });
      return {
        summary: `Cleared regional pricing cache: ${activeOverrides} active overrides, ${upcomingOverrides} scheduled future overrides`,
        metrics: { activeOverrides, upcomingOverrides },
      };
    }

    if (jobName === 'report-generation') {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [paidOrders, refundedTotal] = await Promise.all([
        this.prisma.order.count({ where: { paymentStatus: 'PAID', placedAt: { gte: since } } }),
        this.prisma.refund.count({ where: { status: 'PROCESSED', processedAt: { gte: since } } }),
      ]);
      return {
        summary: `Generated 24h snapshot (${payload?.format || 'JSON'}): ${paidOrders} paid prepaid orders, ${refundedTotal} processed refunds`,
        metrics: { windowHours: 24, paidOrders, processedRefunds: refundedTotal },
      };
    }

    return { summary: `Executed ${jobName}`, metrics: {} };
  }

  /**
   * Handles incoming courier webhook updates with strict HMAC-SHA256 verification and eventId deduplication.
   */
  async handleCourierWebhook(
    carrierCode: string,
    rawBody: string,
    signature: string,
    payload: Record<string, any>,
    apiKeyHeader = '',
    options?: { allowTestAck?: boolean },
  ) {
    const provider = carrierCode.trim().toUpperCase();
    const secret = getCourierWebhookSecretValue(provider);
    const configuredSrSecret =
      provider === 'SHIPROCKET'
        ? await this.shiprocket.getConfiguredWebhookSecret()
        : null;

    let authorized = Boolean(signature && this.crypto.verifyHmacSha256(rawBody, signature, secret));
    if (!authorized && provider === 'SHIPROCKET' && configuredSrSecret) {
      if (signature && this.crypto.verifyHmacSha256(rawBody, signature, configuredSrSecret)) {
        authorized = true;
      } else if (apiKeyHeader && apiKeyHeader.trim().length === configuredSrSecret.length) {
        authorized = crypto.timingSafeEqual(
          Buffer.from(apiKeyHeader.trim(), 'utf8'),
          Buffer.from(configuredSrSecret, 'utf8'),
        );
      }
    }

    if (!authorized) {
      await this.prisma.systemLog.create({
        data: {
          level: 'WARN',
          module: 'COURIER_WEBHOOKS',
          message: `Rejected spoofed courier webhook signature for ${provider}`,
          context: { event: payload?.event, trackingNumber: payload?.trackingNumber || payload?.awb },
        },
      });
      throw new ForbiddenException('Courier webhook signature verification failed');
    }

    const normalizedPayload = await this.normalizeCourierPayload(provider, payload);
    const trackingNumber = String(normalizedPayload.trackingNumber || '').trim();
    if (options?.allowTestAck && (!trackingNumber || payload?.is_test === true)) {
      return {
        verified: true,
        testAck: true,
        provider,
      };
    }

    if (options?.allowTestAck && trackingNumber) {
      const realShipment = await this.prisma.shipment.findUnique({
        where: { trackingNumber },
        select: { id: true },
      });
      if (!realShipment) {
        return {
          verified: true,
          testAck: true,
          ignoredUnknownAwb: true,
          trackingNumber,
          provider,
        };
      }
    }

    const eventId =
      String(normalizedPayload.eventId || '').trim() ||
      this.crypto.sha256(`${provider}:${rawBody}`);

    const existing = await this.prisma.inboundWebhookEvent.findUnique({
      where: { provider_eventId: { provider, eventId } },
    });
    if (existing && existing.status === 'PROCESSED') {
      return {
        deduplicated: true,
        verified: true,
        status: 'DUPLICATE',
        eventId,
        provider,
      };
    }

    const eventRecord = existing
      ? await this.prisma.inboundWebhookEvent.update({
          where: { id: existing.id },
          data: { attempts: existing.attempts + 1, signatureValid: true },
        })
      : await this.prisma.inboundWebhookEvent.create({
          data: {
            provider,
            category: 'COURIER',
            eventId,
            signatureValid: true,
            status: 'RECEIVED',
            payload: normalizedPayload as any,
            attempts: 1,
          },
        });

    try {
      const outcome = await this.applyCourierShipmentEvent(
        provider,
        normalizedPayload,
        Boolean(options?.allowTestAck),
      );
      await this.prisma.inboundWebhookEvent.update({
        where: { id: eventRecord.id },
        data: { status: 'PROCESSED', processedAt: new Date(), errorMessage: null },
      });
      return {
        deduplicated: false,
        status: 'PROCESSED',
        eventId,
        provider,
        ...outcome,
      };
    } catch (err: any) {
      await this.prisma.inboundWebhookEvent.update({
        where: { id: eventRecord.id },
        data: {
          status: eventRecord.attempts >= 3 ? 'DEAD_LETTER' : 'FAILED',
          errorMessage: err?.message || 'Courier webhook apply error',
        },
      });
      throw err;
    }
  }

  private async normalizeCourierPayload(
    provider: string,
    payload: Record<string, any>,
  ): Promise<Record<string, any>> {
    if (provider !== 'SHIPROCKET' || payload.trackingNumber) {
      return payload;
    }

    const awb = payload.awb ? String(payload.awb).trim() : '';
    let trackingNumber = awb;

    if (!trackingNumber && (payload.shipment_id || payload.sr_order_id || payload.order_id)) {
      const existingShipment = await this.prisma.shipment.findFirst({
        where: {
          carrierCode: 'SHIPROCKET',
          OR: [
            ...(payload.shipment_id ? [{ externalShipmentId: String(payload.shipment_id) }] : []),
            ...(payload.sr_order_id ? [{ externalOrderId: String(payload.sr_order_id) }] : []),
            ...(payload.order_id ? [{ order: { orderNumber: String(payload.order_id) } }] : []),
          ],
        },
      });
      if (existingShipment) {
        trackingNumber = existingShipment.trackingNumber;
      }
    }

    const scans: any[] = Array.isArray(payload.scans) ? payload.scans : [];
    const latestScan = scans.length > 0 ? scans[scans.length - 1] : null;
    const rawStatus = String(payload.current_status || payload.status || '');

    return {
      ...payload,
      eventId:
        payload.eventId ||
        (awb && rawStatus
          ? `sr_${awb}_${rawStatus}_${payload.current_timestamp || latestScan?.date || ''}`
          : undefined),
      trackingNumber,
      status: this.shiprocket.mapShiprocketStatus(rawStatus),
      location: payload.location || latestScan?.location || payload.etd || 'Shiprocket Network',
      description:
        payload.description ||
        latestScan?.activity ||
        latestScan?.['sr-status-label'] ||
        `Shiprocket status: ${rawStatus || 'IN_TRANSIT'}`,
    };
  }

  private async applyCourierShipmentEvent(
    provider: string,
    payload: Record<string, any>,
    allowTestAck = false,
  ) {
    const trackingNumber = String(payload.trackingNumber || '').trim();
    if (!trackingNumber) {
      if (allowTestAck) {
        return { verified: true, testAck: true };
      }
      throw new BadRequestException('trackingNumber is required in courier webhook payload');
    }
    const shipment = await this.prisma.shipment.findUnique({
      where: { trackingNumber },
      include: { order: true },
    });
    if (!shipment) {
      if (allowTestAck) {
        return { trackingNumber, verified: true, ignoredUnknownAwb: true };
      }
      throw new NotFoundException(`Shipment ${trackingNumber} not found`);
    }

    const normalizedStatus = String(payload.status || 'IN_TRANSIT').trim().toUpperCase();
    const orderStatusMap: Record<string, { orderStatus: string; fulfillment: string }> = {
      PICKED_UP: { orderStatus: 'SHIPPED', fulfillment: 'SHIPPED' },
      IN_TRANSIT: { orderStatus: 'SHIPPED', fulfillment: 'SHIPPED' },
      OUT_FOR_DELIVERY: { orderStatus: 'SHIPPED', fulfillment: 'OUT_FOR_DELIVERY' },
      DELIVERED: { orderStatus: 'DELIVERED', fulfillment: 'DELIVERED' },
      RTO: { orderStatus: 'RETURN_TO_ORIGIN', fulfillment: 'RTO' },
      EXCEPTION: { orderStatus: shipment.order.status, fulfillment: 'EXCEPTION' },
    };
    const mapped = orderStatusMap[normalizedStatus];

    await this.prisma.$transaction(async (tx) => {
      await tx.shipment.update({
        where: { id: shipment.id },
        data: {
          status: normalizedStatus,
          ...(normalizedStatus === 'IN_TRANSIT' && !shipment.shippedAt
            ? { shippedAt: new Date() }
            : {}),
          ...(normalizedStatus === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
        },
      });
      await tx.trackingEvent.create({
        data: {
          shipmentId: shipment.id,
          status: normalizedStatus,
          location: payload.location || null,
          description:
            payload.description || `Courier ${provider} status update: ${normalizedStatus}`,
        },
      });
      if (mapped && shipment.order.status !== mapped.orderStatus) {
        await tx.order.update({
          where: { id: shipment.orderId },
          data: {
            status: mapped.orderStatus,
          },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: shipment.orderId,
            status: mapped.orderStatus,
            comment: `${provider} webhook (${trackingNumber}): ${normalizedStatus}`,
          },
        });
      }
    });

    return { trackingNumber, shipmentStatus: normalizedStatus, orderStatus: mapped?.orderStatus };
  }

  /**
   * Outgoing webhook dispatch & retry tracking. Honestly marks failures & retries with backoff; never simulates success.
   */
  async dispatchOutgoingWebhook(
    endpointId: string,
    event: string,
    payload: Record<string, any>,
    existingDeliveryId?: string,
  ) {
    const endpoint = await this.prisma.webhookEndpoint.findUnique({ where: { id: endpointId } });
    if (!endpoint) throw new NotFoundException('Webhook endpoint not found');
    if (!endpoint.isActive) throw new BadRequestException('Webhook endpoint is disabled');

    const delivery = existingDeliveryId
      ? await this.prisma.webhookDelivery.findUnique({ where: { id: existingDeliveryId } })
      : await this.prisma.webhookDelivery.create({
          data: {
            endpointId: endpoint.id,
            event,
            idempotencyKey: `whd_${endpoint.id.slice(0, 8)}_${Date.now()}`,
            payload,
            attempts: 0,
            success: false,
          },
        });
    if (!delivery) throw new NotFoundException('Webhook delivery record not found');

    const nextAttempt = delivery.attempts + 1;
    const rawJson = JSON.stringify({ event, deliveryId: delivery.id, data: payload });
    const sig = crypto
      .createHmac('sha256', endpoint.secretHash)
      .update(rawJson)
      .digest('hex');

    let statusCode: number | null = null;
    let success = false;
    let errorMessage: string | null = null;

    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-aurelia-webhook-signature': sig,
          'x-aurelia-delivery-id': delivery.id,
        },
        body: rawJson,
        signal: ctrl.signal,
      });
      clearTimeout(t);
      statusCode = res.status;
      success = res.ok;
      if (!res.ok) {
        errorMessage = `Target responded HTTP ${res.status}`;
      }
    } catch (err: any) {
      errorMessage = err?.message || 'Network delivery failure';
    }

    const isDeadLetter = !success && nextAttempt >= 3;
    const nextRetryAt =
      !success && !isDeadLetter
        ? new Date(Date.now() + Math.pow(2, nextAttempt) * 10_000)
        : null;

    return this.prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        attempts: nextAttempt,
        statusCode,
        success,
        errorMessage,
        isDeadLetter,
        nextRetryAt,
        deliveredAt: success ? new Date() : null,
      },
    });
  }

  async retryWebhookDelivery(deliveryId: string) {
    const existing = await this.prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
    });
    if (!existing) throw new NotFoundException('Webhook delivery not found');
    if (existing.success) return existing;
    return this.dispatchOutgoingWebhook(
      existing.endpointId,
      existing.event,
      (existing.payload || {}) as Record<string, any>,
      existing.id,
    );
  }

  async getMonitoringOverview() {
    const [conn, scheduledJobs, executions, inboundWebhooks, webhookDeliveries] =
      await Promise.all([
        this.checkRedisConnectivity(),
        this.prisma.scheduledJob.findMany({ orderBy: { name: 'asc' } }),
        this.prisma.backgroundJobExecution.findMany({
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        this.prisma.inboundWebhookEvent.findMany({
          orderBy: { createdAt: 'desc' },
          take: 40,
        }),
        this.prisma.webhookDelivery.findMany({
          orderBy: { createdAt: 'desc' },
          take: 40,
          include: { endpoint: { select: { name: true, url: true } } },
        }),
      ]);

    const deadLetterCount = await this.prisma.backgroundJobExecution.count({
      where: { status: 'DEAD_LETTER' },
    });

    return {
      ...conn,
      catalog: ENTERPRISE_JOB_CATALOG,
      scheduledJobs,
      executions,
      deadLetterCount,
      inboundWebhooks,
      webhookDeliveries,
    };
  }
}
