import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { assertPrepaidOnlyMethod, PERMISSIONS } from '@gcp/shared';
import { PaymentsService } from './payments.service';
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

@ApiTags('Prepaid Payments & Refunds')
@Controller('api/v1')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('payments/methods')
  async availableMethods(
    @Query('country') country = 'IN',
    @Query('currency') currency = 'INR',
  ) {
    const methods = await this.payments.getAvailableMethods(country, currency);
    return {
      success: true,
      data: {
        prepaidOnly: true,
        codEnabled: false,
        methods,
      },
    };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('payments/attempt')
  async createAttempt(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body()
    body: {
      idempotencyKey: string;
      checkoutSession: string;
      paymentMethod: string;
      currencyCode?: string;
      shippingAddress: {
        fullName: string;
        phone: string;
        addressLine1: string;
        addressLine2?: string;
        city: string;
        state: string;
        postalCode: string;
        countryCode: string;
      };
    },
  ) {
    const data = await this.payments.createPaymentAttempt({
      ...body,
      userId: customer.userId,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('payments/attempts/:id/status')
  async getAttemptStatus(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('id') id: string,
  ) {
    const data = await this.payments.getAttemptStatusForCustomer(
      id,
      customer.userId,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('payments/attempts/:id/retry')
  async retryAttempt(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('id') id: string,
  ) {
    const data = await this.payments.retryPaymentAttempt(id, customer.userId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('payments/verify')
  async verifyPayment(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body()
    body: {
      attemptId: string;
      gatewayPaymentId: string;
      signature: string;
    },
  ) {
    const data = await this.payments.verifyAndConfirmPrepaidOrder({
      ...body,
      expectedUserId: customer.userId,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('payments/razorpay/verify')
  async verifyRazorpayCheckout(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body()
    body: {
      attemptId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    },
  ) {
    const data = await this.payments.verifyRazorpayCheckoutPayment({
      ...body,
      userId: customer.userId,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('payments/fail')
  async failPayment(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: { attemptId: string; reason: string },
  ) {
    const data = await this.payments.markPaymentFailed(
      body.attemptId,
      body.reason,
      customer.userId,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('payments/sandbox/callback')
  async sandboxCallback(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body()
    body: {
      attemptId: string;
      event: 'payment.captured' | 'payment.pending' | 'payment.failed';
      reason?: string;
    },
  ) {
    const data = await this.payments.dispatchSandboxGatewayCallback(
      customer.userId,
      body,
    );
    return { success: true, data };
  }

  @Post('payments/webhook/:gateway')
  async webhook(
    @Param('gateway') gateway: string,
    @Headers('x-webhook-signature') signature = '',
    @Headers('x-razorpay-signature') rzpSignature = '',
    @Req() req: Request & { rawBody?: Buffer },
    @Body() body: any,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);
    const data = await this.payments.handleWebhook(
      gateway.toUpperCase(),
      rawBody,
      signature,
      body,
      rzpSignature,
    );
    return { success: true, data };
  }

  // ==================== ADMIN PAYMENTS & REFUNDS ====================

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PAYMENTS_VIEW)
  @Get('admin/payments')
  async adminPayments() {
    const data = await this.payments.adminListPayments();
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.ORDERS_REFUND)
  @Get('admin/refunds')
  async adminListRefunds() {
    const data = await this.prisma.refund.findMany({
      include: { order: { select: { orderNumber: true, totalAmount: true, userId: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.REFUNDS_APPROVE)
  @Post('admin/refunds')
  async adminCreateRefund(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body()
    body: {
      orderId: string;
      amount: number;
      reason: string;
      type?: 'FULL' | 'PARTIAL';
      idempotencyKey?: string;
    },
  ) {
    const data = await this.payments.adminInitiateRefund(
      admin.adminUserId,
      admin.email,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.REFUNDS_APPROVE)
  @Post('admin/refunds/:id/retry')
  async adminRetryRefund(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.payments.adminRetryFailedRefund(
      admin.adminUserId,
      admin.email,
      id,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PAYMENTS_RECONCILE)
  @Post('admin/refunds/:id/reconcile')
  async adminReconcileRefund(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { status: 'PROCESSED' | 'FAILED'; gatewayRef?: string; failureReason?: string },
  ) {
    if (!['PROCESSED', 'FAILED'].includes(body.status)) {
      throw new BadRequestException('Reconcile status must be PROCESSED or FAILED');
    }
    const data = await this.payments.applyVerifiedRefundGatewayOutcome({
      refundId: id,
      outcome: body.status,
      gatewayRef: body.gatewayRef,
      failureReason: body.failureReason,
      adminUserId: admin.adminUserId,
      actorEmail: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PAYMENTS_RECONCILE)
  @Post('admin/payments/settlements')
  async adminCreateSettlement(
    @Body()
    body: {
      gatewayCode: string;
      settlementRef: string;
      grossAmount: number;
      feeAmount: number;
      currencyCode?: string;
    },
  ) {
    const netAmount = Math.max(0, Number(body.grossAmount) - Number(body.feeAmount));
    const data = await this.prisma.settlement.create({
      data: {
        gatewayCode: body.gatewayCode,
        settlementRef: body.settlementRef,
        grossAmount: body.grossAmount,
        feeAmount: body.feeAmount,
        netAmount,
        currencyCode: body.currencyCode || 'INR',
        settledAt: new Date(),
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PAYMENTS_RECONCILE)
  @Post('admin/payments/disputes')
  async adminCreateDispute(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body()
    body: {
      paymentTransactionId: string;
      disputeRef: string;
      reason: string;
      amount: number;
      currencyCode?: string;
    },
  ) {
    const ref = (body.disputeRef || '').trim();
    const reason = (body.reason || '').trim();
    const amt = Number(body.amount);
    if (!body.paymentTransactionId || !ref || !reason) {
      throw new BadRequestException('Transaction, dispute reference, and reason are required');
    }
    const txRecord = await this.prisma.paymentTransaction.findUnique({
      where: { id: body.paymentTransactionId },
      include: { order: { select: { orderNumber: true } } },
    });
    if (!txRecord) {
      throw new NotFoundException('Associated payment transaction not found');
    }
    if (!Number.isFinite(amt) || amt <= 0 || amt > Number(txRecord.amount)) {
      throw new BadRequestException(
        `Dispute amount must be > 0 and cannot exceed captured transaction amount (${txRecord.currencyCode} ${Number(txRecord.amount)})`,
      );
    }
    const dup = await this.prisma.paymentDispute.findUnique({ where: { disputeRef: ref } });
    if (dup) {
      throw new ConflictException(`Dispute reference ${ref} already exists`);
    }

    const data = await this.prisma.paymentDispute.create({
      data: {
        paymentTransactionId: txRecord.id,
        disputeRef: ref,
        reason,
        amount: amt,
        currencyCode: (body.currencyCode || txRecord.currencyCode || 'INR').toUpperCase(),
        status: 'OPEN',
      },
      include: {
        transaction: {
          select: {
            gatewayCode: true,
            gatewayReference: true,
            order: { select: { orderNumber: true } },
          },
        },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: 'PAYMENT_DISPUTE_CREATED',
        resource: 'payment_disputes',
        resourceId: data.id,
        afterData: {
          disputeRef: data.disputeRef,
          orderNumber: txRecord.order?.orderNumber,
          amount: Number(data.amount),
          currencyCode: data.currencyCode,
        },
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PAYMENTS_RECONCILE)
  @Patch('admin/payments/disputes/:id')
  async adminUpdateDispute(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    const status = (body.status || '').trim().toUpperCase();
    if (!['OPEN', 'UNDER_REVIEW', 'WON', 'LOST'].includes(status)) {
      throw new BadRequestException('Invalid dispute status');
    }
    const existing = await this.prisma.paymentDispute.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Dispute record not found');

    const data = await this.prisma.paymentDispute.update({
      where: { id },
      data: {
        status,
        ...(status !== 'OPEN' && !existing.evidenceSubmittedAt ? { evidenceSubmittedAt: new Date() } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: 'PAYMENT_DISPUTE_UPDATED',
        resource: 'payment_disputes',
        resourceId: id,
        beforeData: { status: existing.status },
        afterData: { status: data.status },
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Get('admin/payments/config')
  async adminPaymentConfig() {
    const [gateways, methods] = await Promise.all([
      this.prisma.paymentGateway.findMany({ orderBy: { code: 'asc' } }),
      this.prisma.paymentMethod.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    return { success: true, data: { gateways, methods, prepaidOnlyEnforced: true, codAllowed: false } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Patch('admin/payments/gateways/:code')
  async adminUpdateGateway(
    @Param('code') code: string,
    @Body() body: { isActive?: boolean; supportedCountries?: string[]; supportedCurrencies?: string[] },
  ) {
    const data = await this.prisma.paymentGateway.update({
      where: { code: code.toUpperCase() },
      data: {
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.supportedCountries ? { supportedCountries: body.supportedCountries } : {}),
        ...(body.supportedCurrencies ? { supportedCurrencies: body.supportedCurrencies } : {}),
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Patch('admin/payments/methods/:code')
  async adminUpdatePaymentMethod(
    @Param('code') code: string,
    @Body() body: { isActive?: boolean; isPrepaid?: boolean; supportedCountries?: string[]; supportedCurrencies?: string[]; sortOrder?: number },
  ) {
    try {
      assertPrepaidOnlyMethod(code);
    } catch (e: any) {
      throw new BadRequestException(e.message);
    }
    if (body.isPrepaid === false) {
      throw new BadRequestException('Prepaid-only policy strictly forbids disabling prepaid requirement or enabling COD.');
    }
    const data = await this.prisma.paymentMethod.update({
      where: { code: code.toUpperCase() },
      data: {
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.supportedCountries ? { supportedCountries: body.supportedCountries } : {}),
        ...(body.supportedCurrencies ? { supportedCurrencies: body.supportedCurrencies } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: Number(body.sortOrder) } : {}),
      },
    });
    return { success: true, data };
  }
}
