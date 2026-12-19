import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtService } from '@nestjs/jwt';
import { PERMISSIONS } from '@gcp/shared';
import { OrdersService } from './orders.service';
import { JobsService } from '../system-admin/jobs.service';
import {
  AdminAuthGuard,
  AuthenticatedAdmin,
  AuthenticatedCustomer,
  CurrentAdmin,
  CurrentCustomer,
  CustomerAuthGuard,
  RequirePermissions,
} from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { getAdminJwtSecret, getCustomerJwtSecret } from '../../common/security-config';

@ApiTags('Orders, Shipping & Returns')
@Controller('api/v1')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly jobs: JobsService,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly crypto: CryptoService,
  ) {}

  @Post('shipping/webhook/:carrier')
  async courierWebhook(
    @Param('carrier') carrier: string,
    @Headers('x-webhook-signature') signature = '',
    @Headers('x-api-key') apiKey = '',
    @Req() req: Request & { rawBody?: Buffer },
    @Body() body: Record<string, any>,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);
    const data = await this.jobs.handleCourierWebhook(carrier, rawBody, signature, body, apiKey);
    return { success: true, data };
  }

  // Neutral Shiprocket-compatible webhook endpoint (Shiprocket rejects URLs containing "shiprocket" or "sr")
  @Get('courier-events/track')
  courierWebhookHealth() {
    return { success: true, status: 'READY' };
  }

  @Post('courier-events/track')
  @HttpCode(200)
  async neutralCourierWebhook(
    @Headers('x-webhook-signature') signature = '',
    @Headers('x-api-key') apiKey = '',
    @Req() req: Request & { rawBody?: Buffer },
    @Body() body: Record<string, any> = {},
  ) {
    const payload = body && typeof body === 'object' ? body : {};
    const hasEventFields = Boolean(
      payload.awb ||
        payload.trackingNumber ||
        payload.current_status ||
        payload.status ||
        payload.shipment_id ||
        payload.sr_order_id ||
        payload.order_id,
    );
    if (!hasEventFields && !signature && !apiKey) {
      return { success: true, verified: true };
    }
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(payload);
    const data = await this.jobs.handleCourierWebhook(
      'SHIPROCKET',
      rawBody,
      signature,
      payload,
      apiKey,
      { allowTestAck: true },
    );
    return { success: true, data };
  }

  @Get('orders/track')
  async track(@Query('orderNumber') orderNumber = '') {
    const data = await this.orders.trackOrder(orderNumber);
    return { success: true, data };
  }

  @Get('shipping/serviceability')
  async serviceability(
    @Query('postalCode') postalCode = '',
    @Query('country') country = 'IN',
  ) {
    const data = await this.orders.checkServiceability(postalCode, country);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @Get('orders/:orderNumber/label/:trackingNumber')
  async shippingLabel(
    @Param('orderNumber') orderNumber: string,
    @Param('trackingNumber') trackingNumber: string,
    @Query('token') signedToken?: string,
    @Req() req?: Request,
  ) {
    // Path 1: Scoped, expiring cryptographically signed carrier/download token
    if (signedToken !== undefined) {
      if (!this.crypto.verifyShippingLabelToken(signedToken, orderNumber, trackingNumber)) {
        throw new ForbiddenException('Invalid or expired shipping label access token');
      }
      const data = await this.orders.getShippingLabel(orderNumber, trackingNumber);
      return { success: true, data };
    }

    const headerAuth = req?.headers?.authorization;
    const bearer = headerAuth?.startsWith('Bearer ') ? headerAuth.slice(7).trim() : null;
    const adminToken = req?.cookies?.['gcp_admin_token'] || null;
    const customerToken = req?.cookies?.['gcp_customer_token'] || null;

    if (!bearer && !adminToken && !customerToken) {
      throw new UnauthorizedException('Authentication or valid label access token required');
    }

    // Path 2: Admin/Staff RBAC check (try admin cookie or bearer signed with ADMIN_JWT_SECRET)
    const adminCandidate = adminToken || bearer;
    if (adminCandidate) {
      try {
        const payload = await this.jwtService.verifyAsync<{
          sub: string;
          type: string;
          sessionId: string;
        }>(adminCandidate, { secret: getAdminJwtSecret() });

        if (payload.type === 'admin') {
          const session = await this.prisma.adminSession.findUnique({
            where: { id: payload.sessionId },
          });
          if (!session || session.revokedAt || session.expiresAt < new Date()) {
            throw new UnauthorizedException('Admin session revoked or expired');
          }
          const adminUser = await this.prisma.adminUser.findUnique({
            where: { id: payload.sub },
            include: {
              roles: {
                include: {
                  role: { include: { permissions: { include: { permission: true } } } },
                },
              },
              permissionOverrides: { include: { permission: true } },
            },
          });
          if (!adminUser || !adminUser.isActive) {
            throw new UnauthorizedException('Admin account unavailable');
          }
          if (adminUser.mfaEnabled && !session.mfaVerified) {
            throw new ForbiddenException('MFA verification required');
          }
          const roleSlugs = adminUser.roles.map((r) => r.role.slug);
          const permSet = new Set<string>();
          for (const ur of adminUser.roles) {
            for (const rp of ur.role.permissions) permSet.add(rp.permission.key);
          }
          for (const ov of adminUser.permissionOverrides) {
            if (ov.allow) permSet.add(ov.permission.key);
            else permSet.delete(ov.permission.key);
          }
          const allowed =
            roleSlugs.includes('SUPER_ADMIN') ||
            permSet.has(PERMISSIONS.ORDERS_VIEW) ||
            permSet.has(PERMISSIONS.SHIPPING_MANAGE);
          if (!allowed) {
            throw new ForbiddenException('Missing required permission for shipping label access');
          }
          const data = await this.orders.getShippingLabel(orderNumber, trackingNumber);
          return { success: true, data };
        }
      } catch (err) {
        if (err instanceof ForbiddenException || err instanceof UnauthorizedException || err instanceof NotFoundException) {
          throw err;
        }
        // Only fall through to customer verification if bearer wasn't a valid admin JWT
        if (adminToken && !bearer) {
          throw new UnauthorizedException('Invalid or expired admin session');
        }
      }
    }

    // Path 3: Customer ownership verification (anti-enumeration: 403 for any unowned/unknown order)
    const custCandidate = customerToken || bearer;
    if (!custCandidate) {
      throw new UnauthorizedException('Customer authentication required');
    }

    let custPayload: { sub: string; type: string };
    try {
      custPayload = await this.jwtService.verifyAsync<{ sub: string; type: string }>(
        custCandidate,
        { secret: getCustomerJwtSecret() },
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }
    if (custPayload.type !== 'customer') {
      throw new ForbiddenException('Invalid token scope');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: custPayload.sub },
      select: { id: true, status: true },
    });
    if (!user || user.status === 'SUSPENDED' || user.status === 'DELETED') {
      throw new UnauthorizedException('Customer account unavailable');
    }

    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      select: { id: true, userId: true },
    });
    if (!order || order.userId !== user.id) {
      throw new ForbiddenException('Access denied for this shipping label');
    }

    const data = await this.orders.getShippingLabel(orderNumber, trackingNumber);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Post('admin/orders/:orderNumber/label/:trackingNumber/token')
  async issueLabelAccessToken(
    @Param('orderNumber') orderNumber: string,
    @Param('trackingNumber') trackingNumber: string,
    @Query('ttlSeconds') ttlSeconds?: string,
  ) {
    await this.orders.getShippingLabel(orderNumber, trackingNumber);
    const ttl = Math.max(60, Math.min(900, Number(ttlSeconds) || 900));
    const token = this.crypto.signShippingLabelToken(orderNumber, trackingNumber, ttl);
    return {
      success: true,
      data: {
        token,
        expiresInSeconds: ttl,
        signedPath: `/api/v1/orders/${encodeURIComponent(orderNumber)}/label/${encodeURIComponent(trackingNumber)}?token=${encodeURIComponent(token)}`,
      },
    };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('me/orders/:orderNumber/invoice')
  async myOrderInvoice(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('orderNumber') orderNumber: string,
  ) {
    const data = await this.orders.getCustomerInvoice(customer.userId, orderNumber);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('me/orders')
  async myOrders(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const data = await this.orders.listCustomerOrders(customer.userId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('me/orders/:orderNumber')
  async myOrderDetail(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('orderNumber') orderNumber: string,
  ) {
    const data = await this.orders.getCustomerOrder(
      customer.userId,
      orderNumber,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('me/orders/:orderNumber/cancel')
  async cancelMyOrder(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('orderNumber') orderNumber: string,
    @Body() body: { reason: string; requestApproval?: boolean },
  ) {
    const data = await this.orders.cancelCustomerOrder(
      customer.userId,
      orderNumber,
      body.reason,
      Boolean(body.requestApproval),
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('me/returns')
  async myReturns(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const [returns, replacements, reasons] = await Promise.all([
      this.prisma.returnRequest.findMany({
        where: { userId: customer.userId },
        include: { order: { select: { orderNumber: true } }, items: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.replacementRequest.findMany({
        where: { userId: customer.userId },
        include: { order: { select: { orderNumber: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.returnReason.findMany({ where: { isActive: true } }),
    ]);
    return { success: true, data: { returns, replacements, reasons } };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('me/returns')
  async requestReturn(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: any,
  ) {
    const data = await this.orders.createReturnRequest(customer.userId, body);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('me/replacements')
  async requestReplacement(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: { orderId: string; reason: string },
  ) {
    const data = await this.orders.createReplacementRequest(
      customer.userId,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('me/refunds')
  async myRefunds(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const data = await this.prisma.refund.findMany({
      where: { order: { userId: customer.userId } },
      include: { order: { select: { orderNumber: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  // ==================== ADMIN ORDERS & SHIPPING ====================

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  @Get('admin/orders')
  async adminOrders(@Query('status') status?: string) {
    const data = await this.orders.adminListOrders(status);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.ORDERS_EDIT)
  @Patch('admin/orders/:id/status')
  async adminUpdateStatus(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { status: string; comment?: string },
  ) {
    const data = await this.orders.adminUpdateOrderStatus(
      admin.adminUserId,
      admin.email,
      id,
      body.status,
      body.comment,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Post('admin/orders/:id/shipment')
  async adminCreateShipment(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { carrierCode: string; trackingNumber?: string; manualOnly?: boolean },
  ) {
    const data = await this.orders.adminCreateShipment(
      admin.adminUserId,
      admin.email,
      id,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Get('admin/orders/:id/shiprocket/couriers')
  async getOrderShiprocketCouriers(
    @Param('id') id: string,
    @Query('weightKg') weightKg?: string,
  ) {
    const data = await this.orders.getShiprocketCourierOptionsForOrder(
      id,
      weightKg ? Number(weightKg) : undefined,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Post('admin/orders/:id/shiprocket/push')
  async pushOrderToShiprocket(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body()
    body: {
      courierId?: number;
      pickupLocation?: string;
      weightKg?: number;
      lengthCm?: number;
      breadthCm?: number;
      heightCm?: number;
      assignAwb?: boolean;
      generateLabel?: boolean;
      schedulePickup?: boolean;
    },
  ) {
    const data = await this.orders.pushOrderToShiprocket(
      admin.adminUserId,
      admin.email,
      id,
      body || {},
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Post('admin/shipments/:id/shiprocket/pickup')
  async shiprocketSchedulePickup(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body?: { courierId?: number },
  ) {
    const data = await this.orders.shiprocketSchedulePickup(
      admin.adminUserId,
      admin.email,
      id,
      body?.courierId,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Post('admin/shipments/:id/shiprocket/label')
  async shiprocketGenerateLabel(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.orders.shiprocketGenerateLabel(
      admin.adminUserId,
      admin.email,
      id,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Post('admin/shipments/:id/shiprocket/sync')
  async shiprocketSyncTracking(@Param('id') id: string) {
    const data = await this.orders.shiprocketSyncTracking(id);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Post('admin/shipments/:id/shiprocket/cancel')
  async shiprocketCancelShipment(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.orders.shiprocketCancelShipment(
      admin.adminUserId,
      admin.email,
      id,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Get('admin/shipping')
  async adminShippingOverview() {
    const [carriers, zones, methods, shipments] = await Promise.all([
      this.prisma.shippingCarrier.findMany(),
      this.prisma.shippingZone.findMany({ include: { rates: { include: { method: true } } } }),
      this.prisma.shippingMethod.findMany({ include: { carrier: true } }),
      this.prisma.shipment.findMany({
        include: {
          order: { select: { orderNumber: true, countryCode: true } },
          trackingEvents: { orderBy: { occurredAt: 'desc' }, take: 3 },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    return { success: true, data: { carriers, zones, methods, shipments } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.ORDERS_EDIT)
  @Get('admin/returns')
  async adminReturns() {
    const [returns, replacements, cancellations] = await Promise.all([
      this.prisma.returnRequest.findMany({
        include: {
          order: { select: { orderNumber: true, totalAmount: true, currencyCode: true } },
          user: { select: { email: true } },
          items: { include: { orderItem: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.replacementRequest.findMany({
        include: {
          order: { select: { orderNumber: true } },
          user: { select: { email: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.orderCancellation.findMany({
        include: {
          order: {
            select: { orderNumber: true, totalAmount: true, currencyCode: true, status: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { success: true, data: { returns, replacements, cancellations } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.ORDERS_EDIT)
  @Post('admin/cancellations/:id/review')
  async adminReviewCancellation(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { decision: 'APPROVED' | 'REJECTED'; note?: string },
  ) {
    if (!['APPROVED', 'REJECTED'].includes(body.decision)) {
      throw new BadRequestException('Decision must be APPROVED or REJECTED');
    }
    const data = await this.orders.adminReviewCancellation(
      admin.adminUserId,
      admin.email,
      id,
      body.decision,
      body.note,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.ORDERS_EDIT)
  @Patch('admin/returns/:id')
  async adminUpdateReturn(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body()
    body: {
      status?: string;
      returnCarrier?: string;
      returnTrackingNumber?: string;
      trackingUrl?: string;
    },
  ) {
    const data = await this.orders.adminUpdateReturnStatus(
      admin.adminUserId,
      admin.email,
      id,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.ORDERS_EDIT)
  @Post('admin/returns/:id/inspect')
  async adminInspectReturn(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body()
    body: {
      outcome: 'ACCEPTED' | 'PARTIALLY_ACCEPTED' | 'REJECTED' | 'DAMAGED';
      notes?: string;
      items: Array<{
        returnItemId: string;
        acceptedQty: number;
        damagedQty: number;
        rejectedQty: number;
        conditionNote?: string;
      }>;
      initiateRefund?: boolean;
      refundDamagedItems?: boolean;
    },
  ) {
    const data = await this.orders.adminInspectReturn(
      admin.adminUserId,
      admin.email,
      id,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.ORDERS_EDIT)
  @Patch('admin/replacements/:id')
  async adminUpdateReplacement(
    @Param('id') id: string,
    @Body() body: { status: string; newOrderRef?: string },
  ) {
    const data = await this.prisma.replacementRequest.update({
      where: { id },
      data: {
        status: body.status,
        ...(body.newOrderRef ? { newOrderRef: body.newOrderRef } : {}),
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.ORDERS_EDIT)
  @Post('admin/orders/:id/notes')
  async adminAddOrderNote(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { note: string; isInternal?: boolean },
  ) {
    const data = await this.orders.adminAddOrderNote(
      admin.adminUserId,
      admin.email,
      id,
      body.note,
      body.isInternal,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Post('admin/shipping/zones')
  async adminCreateShippingZone(
    @Body() body: { name: string; countries: string[]; methodId?: string; baseRate?: number; perKgRate?: number; freeAboveAmount?: number },
  ) {
    const zone = await this.prisma.shippingZone.create({
      data: { name: body.name, countries: body.countries },
    });
    if (body.methodId) {
      await this.prisma.shippingRate.create({
        data: {
          zoneId: zone.id,
          methodId: body.methodId,
          baseRate: body.baseRate ?? 199,
          perKgRate: body.perKgRate ?? 50,
          freeAboveAmount: body.freeAboveAmount ?? null,
        },
      });
    }
    return { success: true, data: zone };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Post('admin/shipping/shipments/:id/events')
  async adminAddTrackingEvent(
    @Param('id') id: string,
    @Body() body: { status: string; location: string; description: string },
  ) {
    const ev = await this.prisma.trackingEvent.create({
      data: {
        shipmentId: id,
        status: body.status,
        location: body.location,
        description: body.description,
      },
    });
    const shipment = await this.prisma.shipment.update({
      where: { id },
      data: {
        status: body.status,
        ...(body.status === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
      },
    });
    if (body.status === 'DELIVERED') {
      await this.prisma.order.update({
        where: { id: shipment.orderId },
        data: { status: 'DELIVERED' },
      });
    }
    return { success: true, data: ev };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Patch('admin/shipping/carriers/:code')
  async adminToggleCarrier(
    @Param('code') code: string,
    @Body() body: { isActive: boolean },
  ) {
    const data = await this.prisma.shippingCarrier.update({
      where: { code: code.toUpperCase() },
      data: { isActive: body.isActive },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Patch('admin/shipping/rates/:id')
  async adminUpdateRate(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body()
    body: {
      zoneId?: string;
      methodId?: string;
      minWeightGrams?: number;
      maxWeightGrams?: number;
      baseRate?: number;
      perKgRate?: number;
      freeAboveAmount?: number | null;
      currencyCode?: string;
    },
  ) {
    const existing = await this.prisma.shippingRate.findUnique({ where: { id } });
    if (!existing) {
      throw new BadRequestException('Shipping rate not found');
    }
    const minW = body.minWeightGrams !== undefined ? Number(body.minWeightGrams) : existing.minWeightGrams;
    const maxW = body.maxWeightGrams !== undefined ? Number(body.maxWeightGrams) : existing.maxWeightGrams;
    const base = body.baseRate !== undefined ? Number(body.baseRate) : Number(existing.baseRate);
    const perKg = body.perKgRate !== undefined ? Number(body.perKgRate) : Number(existing.perKgRate);
    const freeAbove =
      body.freeAboveAmount === null
        ? null
        : body.freeAboveAmount !== undefined
        ? Number(body.freeAboveAmount)
        : existing.freeAboveAmount !== null
        ? Number(existing.freeAboveAmount)
        : null;

    if (!Number.isFinite(base) || base < 0 || !Number.isFinite(perKg) || perKg < 0) {
      throw new BadRequestException('Base rate and per-kg rate must be non-negative numbers');
    }
    if (!Number.isFinite(minW) || minW < 0 || !Number.isFinite(maxW) || maxW < minW) {
      throw new BadRequestException('Weight range must have non-negative minWeightGrams <= maxWeightGrams');
    }
    if (freeAbove !== null && (!Number.isFinite(freeAbove) || freeAbove < 0)) {
      throw new BadRequestException('Free-above threshold must be empty or non-negative');
    }
    if (body.zoneId) {
      const zn = await this.prisma.shippingZone.findUnique({ where: { id: body.zoneId } });
      if (!zn) throw new BadRequestException('Target shipping zone not found');
    }
    if (body.methodId) {
      const mt = await this.prisma.shippingMethod.findUnique({ where: { id: body.methodId } });
      if (!mt) throw new BadRequestException('Target shipping method not found');
    }

    const data = await this.prisma.shippingRate.update({
      where: { id },
      data: {
        ...(body.zoneId ? { zoneId: body.zoneId } : {}),
        ...(body.methodId ? { methodId: body.methodId } : {}),
        minWeightGrams: Math.round(minW),
        maxWeightGrams: Math.round(maxW),
        baseRate: base,
        perKgRate: perKg,
        freeAboveAmount: freeAbove,
        ...(body.currencyCode ? { currencyCode: body.currencyCode.trim().toUpperCase() } : {}),
      },
      include: { method: true, zone: true },
    });

    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: 'SHIPPING_RATE_UPDATED',
        resource: 'shipping_rates',
        resourceId: id,
        beforeData: {
          baseRate: Number(existing.baseRate),
          perKgRate: Number(existing.perKgRate),
          freeAboveAmount: existing.freeAboveAmount !== null ? Number(existing.freeAboveAmount) : null,
          minWeightGrams: existing.minWeightGrams,
          maxWeightGrams: existing.maxWeightGrams,
          zoneId: existing.zoneId,
          methodId: existing.methodId,
        },
        afterData: {
          baseRate: Number(data.baseRate),
          perKgRate: Number(data.perKgRate),
          freeAboveAmount: data.freeAboveAmount !== null ? Number(data.freeAboveAmount) : null,
          minWeightGrams: data.minWeightGrams,
          maxWeightGrams: data.maxWeightGrams,
          zoneId: data.zoneId,
          methodId: data.methodId,
        },
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SHIPPING_MANAGE)
  @Patch('admin/shipping/methods/:id')
  async adminUpdateShippingMethod(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { name?: string; minDays?: number; maxDays?: number; isActive?: boolean },
  ) {
    const existing = await this.prisma.shippingMethod.findUnique({ where: { id } });
    if (!existing) {
      throw new BadRequestException('Shipping method not found');
    }
    const minDays = body.minDays !== undefined ? Number(body.minDays) : existing.minDays;
    const maxDays = body.maxDays !== undefined ? Number(body.maxDays) : existing.maxDays;
    const name = body.name !== undefined ? body.name.trim() : existing.name;
    if (!name) {
      throw new BadRequestException('Shipping method name is required');
    }
    if (!Number.isFinite(minDays) || minDays < 0 || !Number.isFinite(maxDays) || maxDays < minDays) {
      throw new BadRequestException('Estimated delivery days must satisfy 0 <= minDays <= maxDays');
    }

    const data = await this.prisma.shippingMethod.update({
      where: { id },
      data: {
        name,
        minDays: Math.round(minDays),
        maxDays: Math.round(maxDays),
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
      },
      include: { carrier: true },
    });

    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: 'SHIPPING_METHOD_UPDATED',
        resource: 'shipping_methods',
        resourceId: id,
        beforeData: {
          name: existing.name,
          minDays: existing.minDays,
          maxDays: existing.maxDays,
          isActive: existing.isActive,
        },
        afterData: {
          name: data.name,
          minDays: data.minDays,
          maxDays: data.maxDays,
          isActive: data.isActive,
        },
      },
    });
    return { success: true, data };
  }
}
