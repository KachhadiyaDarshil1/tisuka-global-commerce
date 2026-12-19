import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertPrepaidOnlyMethod } from '@gcp/shared';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { InventoryService } from '../inventory/inventory.service';
import { CartService } from '../cart-checkout/cart.service';
import { AuditService } from '../../common/audit.service';
import { getGatewayWebhookSecretValue } from '../../common/security-config';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly inventory: InventoryService,
    private readonly cartService: CartService,
    private readonly audit: AuditService,
  ) {}

  private getGatewayWebhookSecret(gatewayCode: string): string {
    return getGatewayWebhookSecretValue(gatewayCode);
  }

  private async getRazorpayCredentials(): Promise<{
    keyId: string;
    keySecret: string;
    webhookSecret: string;
  } | null> {
    const integration = await this.prisma.integration.findUnique({
      where: { code: 'RAZORPAY' },
      include: { credentials: true },
    });
    if (integration && integration.isEnabled && integration.status === 'CONNECTED') {
      const keyCred = integration.credentials.find((c) => c.keyName === 'apiKey');
      const secretCred = integration.credentials.find((c) => c.keyName === 'apiSecret');
      const whCred = integration.credentials.find((c) => c.keyName === 'webhookSecret');
      const keyId = keyCred ? this.crypto.decryptSecret(keyCred.encryptedVal).trim() : '';
      const keySecret = secretCred
        ? this.crypto.decryptSecret(secretCred.encryptedVal).trim()
        : '';
      const webhookSecret = whCred
        ? this.crypto.decryptSecret(whCred.encryptedVal).trim()
        : '';
      if (keyId && keySecret) {
        return { keyId, keySecret, webhookSecret };
      }
    }

    const envKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const envSecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (envKeyId && envSecret) {
      return {
        keyId: envKeyId,
        keySecret: envSecret,
        webhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
      };
    }
    return null;
  }

  private async callRazorpayApi(
    method: 'GET' | 'POST',
    endpoint: string,
    creds: { keyId: string; keySecret: string },
    body?: Record<string, any>,
  ) {
    const authHeader = `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')}`;
    const res = await fetch(`https://api.razorpay.com/v1${endpoint}`, {
      method,
      headers: {
        Authorization: authHeader,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const json: any = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = json?.error?.description || `Razorpay API returned HTTP ${res.status}`;
      throw new BadRequestException(`Razorpay error: ${msg}`);
    }
    return json;
  }

  private buildRazorpayCheckoutPayload(params: {
    keyId: string;
    orderId: string;
    amount: any;
    currencyCode: string;
    paymentMethod: string;
    fullName?: string;
    phone?: string;
    email?: string;
  }) {
    const amountSubunits = Math.round(Number(params.amount) * 100);
    return {
      keyId: params.keyId,
      orderId: params.orderId,
      amountSubunits,
      currency: params.currencyCode,
      name: 'Tisuka',
      description: `100% Prepaid Order (${params.paymentMethod})`,
      prefill: {
        name: params.fullName || '',
        contact: params.phone || '',
        email: params.email || '',
      },
      preferredMethodHint: params.paymentMethod,
    };
  }

  async getAvailableMethods(countryCode = 'IN', currencyCode = 'INR') {
    const methods = await this.prisma.paymentMethod.findMany({
      where: { isActive: true, isPrepaid: true },
      orderBy: { sortOrder: 'asc' },
    });
    return methods.filter((m) => {
      const countries = (m.supportedCountries as string[]) || [];
      const currencies = (m.supportedCurrencies as string[]) || [];
      return (
        countries.includes(countryCode.toUpperCase()) &&
        currencies.includes(currencyCode.toUpperCase())
      );
    });
  }

  async createPaymentAttempt(params: {
    userId: string;
    idempotencyKey: string;
    checkoutSession: string;
    paymentMethod: string;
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
    currencyCode?: string;
  }) {
    // 1. Strictly enforce prepaid-only business rule
    let normalizedMethod: string;
    try {
      normalizedMethod = assertPrepaidOnlyMethod(params.paymentMethod);
    } catch (e: any) {
      throw new BadRequestException(e.message);
    }

    // 2. Idempotency check (prevents duplicate payment attempts or duplicate orders)
    const existingAttempt = await this.prisma.paymentAttempt.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
      include: { transaction: { include: { order: true } } },
    });
    if (existingAttempt) {
      if (existingAttempt.userId !== params.userId) {
        throw new ForbiddenException('Idempotency key belongs to another account');
      }
      return {
        attempt: existingAttempt,
        alreadyProcessed: existingAttempt.status === 'VERIFIED',
        orderNumber: existingAttempt.transaction?.order?.orderNumber || null,
      };
    }

    // 3. Authoritative backend cart & pricing calculation (never trust browser totals)
    const countryCode = params.shippingAddress.countryCode.toUpperCase();
    const cartSummary = await this.cartService.getOrCreateCart({
      userId: params.userId,
      countryCode,
      currencyCode: params.currencyCode,
    });
    if (cartSummary.items.length === 0 || cartSummary.totalAmount <= 0) {
      throw new BadRequestException(
        'Cannot initiate prepaid payment on empty or zero-value cart',
      );
    }

    // 4. Verify method eligibility for customer country & currency
    const methodRecord = await this.prisma.paymentMethod.findUnique({
      where: { code: normalizedMethod },
    });
    if (!methodRecord || !methodRecord.isActive || !methodRecord.isPrepaid) {
      throw new BadRequestException(
        `Prepaid method ${normalizedMethod} is not active`,
      );
    }
    const eligibleCountries = (methodRecord.supportedCountries as string[]) || [];
    const eligibleCurrencies = (methodRecord.supportedCurrencies as string[]) || [];
    if (
      !eligibleCountries.includes(countryCode) ||
      !eligibleCurrencies.includes(cartSummary.currencyCode)
    ) {
      throw new BadRequestException(
        `Payment method ${normalizedMethod} is not eligible for ${countryCode} / ${cartSummary.currencyCode}`,
      );
    }

    const gateway = await this.prisma.paymentGateway.findUnique({
      where: { code: methodRecord.gatewayCode },
    });
    if (!gateway || !gateway.isActive) {
      throw new BadRequestException(
        `Payment gateway ${methodRecord.gatewayCode} is currently unavailable`,
      );
    }

    // Ensure non-expired stock reservation exists for this checkout session
    await this.inventory.releaseExpiredReservations();
    const activeRes = await this.prisma.stockReservation.count({
      where: {
        checkoutSession: params.checkoutSession,
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
    });
    if (activeRes === 0) {
      await this.inventory.reserveForCheckout(
        params.checkoutSession,
        cartSummary.items.map((i: any) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
        15,
      );
    }

    let gatewayOrderId = `gw_${gateway.code.toLowerCase()}_${crypto.randomUUID().slice(0, 12)}`;
    let razorpayCheckout: ReturnType<PaymentsService['buildRazorpayCheckoutPayload']> | null =
      null;

    if (gateway.code === 'RAZORPAY') {
      const rzpCreds = await this.getRazorpayCredentials();
      if (rzpCreds) {
        const amountSubunits = Math.round(Number(cartSummary.totalAmount) * 100);
        const rzpOrder = await this.callRazorpayApi('POST', '/orders', rzpCreds, {
          amount: amountSubunits,
          currency: cartSummary.currencyCode,
          receipt: params.checkoutSession.slice(0, 40),
          notes: {
            checkoutSession: params.checkoutSession,
            userId: params.userId,
            paymentMethod: normalizedMethod,
          },
        });
        gatewayOrderId = rzpOrder.id;
        const userRec = await this.prisma.user.findUnique({
          where: { id: params.userId },
          select: { email: true },
        });
        razorpayCheckout = this.buildRazorpayCheckoutPayload({
          keyId: rzpCreds.keyId,
          orderId: gatewayOrderId,
          amount: cartSummary.totalAmount,
          currencyCode: cartSummary.currencyCode,
          paymentMethod: normalizedMethod,
          fullName: params.shippingAddress.fullName,
          phone: params.shippingAddress.phone,
          email: userRec?.email,
        });
      } else if (process.env.NODE_ENV === 'production') {
        throw new BadRequestException(
          'Razorpay is not configured yet. Please save and enable your Razorpay API keys in Seller Hub -> Payment & App Setup.',
        );
      }
    }

    const attempt = await this.prisma.paymentAttempt.create({
      data: {
        idempotencyKey: params.idempotencyKey,
        checkoutSession: params.checkoutSession,
        userId: params.userId,
        gatewayId: gateway.id,
        gatewayCode: gateway.code,
        paymentMethod: normalizedMethod,
        amount: cartSummary.totalAmount,
        currencyCode: cartSummary.currencyCode,
        status: 'PENDING',
        gatewayOrderId,
        cartSnapshot: cartSummary,
        addressSnapshot: params.shippingAddress,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    // Never expose any HMAC signature or signing secret to the browser
    return {
      attempt,
      gatewayConfig: gateway.configPublic,
      razorpayCheckout,
    };
  }

  /**
   * Authoritative HMAC payload binds gatewayCode, gatewayOrderId, gatewayPaymentId, amount, and currencyCode.
   */
  computeCaptureSignature(params: {
    gatewayCode: string;
    gatewayOrderId: string;
    gatewayPaymentId: string;
    amount: string | number;
    currencyCode: string;
  }): string {
    const payload = `${params.gatewayCode}:${params.gatewayOrderId}:${params.gatewayPaymentId}:${Number(params.amount).toFixed(2)}:${params.currencyCode}:PAID`;
    return this.crypto.computeHmacSha256(
      payload,
      this.getGatewayWebhookSecret(params.gatewayCode),
    );
  }

  /**
   * Authoritative server-side status check. Automatically expires overdue attempts & releases stock.
   */
  async getAttemptStatusForCustomer(attemptId: string, userId: string) {
    const attempt = await this.prisma.paymentAttempt.findUnique({
      where: { id: attemptId },
      include: { transaction: { include: { order: true } } },
    });
    if (!attempt) throw new NotFoundException('Payment attempt not found');
    if (attempt.userId !== userId) {
      throw new ForbiddenException('Access denied for this payment attempt');
    }

    if (
      (attempt.status === 'PENDING' || attempt.status === 'INITIATED') &&
      attempt.expiresAt < new Date()
    ) {
      const expired = await this.expirePaymentAttempt(attempt.id);
      return {
        id: expired.id,
        status: expired.status,
        gatewayCode: expired.gatewayCode,
        gatewayOrderId: expired.gatewayOrderId,
        paymentMethod: expired.paymentMethod,
        amount: expired.amount,
        currencyCode: expired.currencyCode,
        failureReason: expired.failureReason,
        expiresAt: expired.expiresAt,
        orderNumber: null,
        canRetry: true,
      };
    }

    let razorpayCheckout: ReturnType<PaymentsService['buildRazorpayCheckoutPayload']> | null =
      null;
    if (
      attempt.gatewayCode === 'RAZORPAY' &&
      attempt.gatewayOrderId?.startsWith('order_') &&
      ['PENDING', 'INITIATED'].includes(attempt.status)
    ) {
      const rzpCreds = await this.getRazorpayCredentials();
      if (rzpCreds) {
        const addr = (attempt.addressSnapshot as any) || {};
        const userRec = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { email: true },
        });
        razorpayCheckout = this.buildRazorpayCheckoutPayload({
          keyId: rzpCreds.keyId,
          orderId: attempt.gatewayOrderId,
          amount: attempt.amount,
          currencyCode: attempt.currencyCode,
          paymentMethod: attempt.paymentMethod,
          fullName: addr.fullName,
          phone: addr.phone,
          email: userRec?.email,
        });
      }
    }

    return {
      id: attempt.id,
      status: attempt.status,
      gatewayCode: attempt.gatewayCode,
      gatewayOrderId: attempt.gatewayOrderId,
      paymentMethod: attempt.paymentMethod,
      amount: attempt.amount,
      currencyCode: attempt.currencyCode,
      failureReason: attempt.failureReason,
      expiresAt: attempt.expiresAt,
      orderNumber: attempt.transaction?.order?.orderNumber || null,
      canRetry: attempt.status === 'FAILED' || attempt.status === 'EXPIRED',
      razorpayCheckout,
      sandboxAllowed:
        process.env.NODE_ENV !== 'production' && !attempt.gatewayOrderId?.startsWith('order_'),
    };
  }

  async expirePaymentAttempt(attemptId: string) {
    const attempt = await this.prisma.paymentAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt) throw new NotFoundException('Payment attempt not found');
    if (attempt.status === 'VERIFIED') return attempt;

    const updated = await this.prisma.paymentAttempt.update({
      where: { id: attemptId },
      data: {
        status: 'EXPIRED',
        failureReason:
          attempt.failureReason ||
          'Checkout reservation window expired before verified payment capture',
      },
    });

    await this.inventory.releaseReservationsForSession(
      attempt.checkoutSession,
      'Payment attempt expired',
    );
    return updated;
  }

  /**
   * Clean retry on a FAILED or EXPIRED attempt: creates a fresh checkoutSession,
   * reserves inventory again, and issues a brand-new PaymentAttempt (never reuses a closed attempt).
   */
  async retryPaymentAttempt(attemptId: string, userId: string) {
    const prev = await this.prisma.paymentAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!prev) throw new NotFoundException('Payment attempt not found');
    if (prev.userId !== userId) {
      throw new ForbiddenException('Access denied for this payment attempt');
    }
    if (prev.status === 'VERIFIED') {
      throw new ConflictException('Payment already verified; cannot retry a paid order');
    }
    if (prev.status === 'PENDING' && prev.expiresAt > new Date()) {
      await this.markPaymentFailed(
        prev.id,
        'Superseded by customer retry attempt',
        userId,
      );
    }

    const addr = prev.addressSnapshot as any;
    const freshCheckoutSession = `chk_retry_${crypto.randomUUID()}`;
    return this.createPaymentAttempt({
      userId,
      idempotencyKey: `retry_${prev.id}_${crypto.randomUUID()}`,
      checkoutSession: freshCheckoutSession,
      paymentMethod: prev.paymentMethod,
      currencyCode: prev.currencyCode,
      shippingAddress: addr,
    });
  }

  async verifyRazorpayCheckoutPayment(params: {
    attemptId: string;
    userId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    if (!params.razorpayOrderId || !params.razorpayPaymentId || !params.razorpaySignature) {
      throw new BadRequestException(
        'Missing Razorpay order ID, payment ID, or signature',
      );
    }

    const attempt = await this.prisma.paymentAttempt.findUnique({
      where: { id: params.attemptId },
      include: { transaction: { include: { order: true } } },
    });
    if (!attempt) throw new NotFoundException('Payment attempt not found');
    if (attempt.userId !== params.userId) {
      throw new ForbiddenException('Access denied for this payment attempt');
    }
    if (attempt.gatewayCode !== 'RAZORPAY') {
      throw new BadRequestException('Attempt is not a Razorpay transaction');
    }
    if (attempt.status === 'VERIFIED' && attempt.transaction?.order) {
      return {
        alreadyConfirmed: true,
        order: attempt.transaction.order,
        transaction: attempt.transaction,
      };
    }
    if (attempt.gatewayOrderId !== params.razorpayOrderId) {
      throw new ForbiddenException('Razorpay order ID mismatch');
    }

    const rzpCreds = await this.getRazorpayCredentials();
    if (!rzpCreds) {
      throw new BadRequestException('Razorpay credentials are not active');
    }

    // 1. Verify official Razorpay Checkout HMAC-SHA256(order_id|payment_id, keySecret)
    const sigValid = this.crypto.verifyHmacSha256(
      `${params.razorpayOrderId}|${params.razorpayPaymentId}`,
      params.razorpaySignature,
      rzpCreds.keySecret,
    );
    if (!sigValid) {
      await this.prisma.systemLog.create({
        data: {
          level: 'WARN',
          module: 'PAYMENTS',
          message: 'Rejected Razorpay payment with invalid checkout signature',
          context: {
            attemptId: attempt.id,
            razorpayOrderId: params.razorpayOrderId,
            razorpayPaymentId: params.razorpayPaymentId,
          },
        },
      });
      throw new ForbiddenException('Invalid Razorpay payment signature');
    }

    // 2. Authoritative server-to-server check with Razorpay Payments API
    let rpPayment = await this.callRazorpayApi(
      'GET',
      `/payments/${encodeURIComponent(params.razorpayPaymentId)}`,
      rzpCreds,
    );
    if (rpPayment.order_id !== params.razorpayOrderId) {
      throw new ForbiddenException('Razorpay payment does not match expected order');
    }
    const expectedSubunits = Math.round(Number(attempt.amount) * 100);
    if (
      Number(rpPayment.amount) !== expectedSubunits ||
      String(rpPayment.currency || '').toUpperCase() !== attempt.currencyCode.toUpperCase()
    ) {
      throw new ForbiddenException('Razorpay payment amount or currency mismatch');
    }
    if (rpPayment.status === 'authorized') {
      rpPayment = await this.callRazorpayApi(
        'POST',
        `/payments/${encodeURIComponent(params.razorpayPaymentId)}/capture`,
        rzpCreds,
        {
          amount: expectedSubunits,
          currency: attempt.currencyCode,
        },
      );
    }
    if (rpPayment.status !== 'captured') {
      throw new BadRequestException(
        `Razorpay payment status is "${rpPayment.status}" and cannot confirm order yet`,
      );
    }

    const internalSig = this.computeCaptureSignature({
      gatewayCode: attempt.gatewayCode,
      gatewayOrderId: attempt.gatewayOrderId,
      gatewayPaymentId: params.razorpayPaymentId,
      amount: attempt.amount.toString(),
      currencyCode: attempt.currencyCode,
    });

    return this.verifyAndConfirmPrepaidOrder({
      attemptId: attempt.id,
      gatewayPaymentId: params.razorpayPaymentId,
      signature: internalSig,
      expectedUserId: params.userId,
      reportedAmount: Number(rpPayment.amount) / 100,
      reportedCurrency: rpPayment.currency,
    });
  }

  async verifyAndConfirmPrepaidOrder(input: {
    attemptId: string;
    gatewayPaymentId: string;
    signature: string;
    expectedUserId?: string;
    reportedAmount?: number;
    reportedCurrency?: string;
  }) {
    if (!input.gatewayPaymentId || !input.signature) {
      throw new BadRequestException(
        'Gateway payment reference and signature are required',
      );
    }

    const attempt = await this.prisma.paymentAttempt.findUnique({
      where: { id: input.attemptId },
      include: { transaction: { include: { order: true } } },
    });
    if (!attempt) throw new NotFoundException('Payment attempt not found');

    if (input.expectedUserId && attempt.userId !== input.expectedUserId) {
      throw new ForbiddenException('Access denied for this payment attempt');
    }

    // Idempotent return if already verified
    if (attempt.status === 'VERIFIED' && attempt.transaction?.order) {
      return {
        alreadyConfirmed: true,
        order: attempt.transaction.order,
        transaction: attempt.transaction,
      };
    }

    if (attempt.status === 'FAILED' || attempt.status === 'EXPIRED') {
      throw new ConflictException(
        'This payment attempt is closed. Please initiate a new retry attempt.',
      );
    }

    if (attempt.expiresAt < new Date()) {
      await this.expirePaymentAttempt(attempt.id);
      throw new ConflictException(
        'Checkout reservation expired. Stock has been released — please retry checkout.',
      );
    }

    // Verify amount & currency if reported by gateway callback
    if (
      input.reportedAmount !== undefined &&
      Math.abs(Number(input.reportedAmount) - Number(attempt.amount)) > 0.01
    ) {
      throw new ForbiddenException('Payment amount mismatch detected');
    }
    if (
      input.reportedCurrency &&
      input.reportedCurrency.toUpperCase() !== attempt.currencyCode.toUpperCase()
    ) {
      throw new ForbiddenException('Payment currency mismatch detected');
    }

    // Strict prepaid-only re-validation before capture
    assertPrepaidOnlyMethod(attempt.paymentMethod);

    // Verify trusted HMAC gateway signature bound to gatewayOrderId + gatewayPaymentId + amount + currency
    const expectedPayload = `${attempt.gatewayCode}:${attempt.gatewayOrderId}:${input.gatewayPaymentId}:${Number(attempt.amount).toFixed(2)}:${attempt.currencyCode}:PAID`;
    const secret = this.getGatewayWebhookSecret(attempt.gatewayCode);
    const sigValid = this.crypto.verifyHmacSha256(
      expectedPayload,
      input.signature,
      secret,
    );

    if (!sigValid) {
      await this.prisma.systemLog.create({
        data: {
          level: 'WARN',
          module: 'PAYMENTS',
          message: 'Rejected payment verification with invalid gateway signature',
          context: {
            attemptId: attempt.id,
            gatewayCode: attempt.gatewayCode,
            gatewayPaymentId: input.gatewayPaymentId,
          },
        },
      });
      throw new ForbiddenException('Invalid payment gateway signature');
    }

    // Prevent duplicate gatewayPaymentId across different attempts
    const existingRef = await this.prisma.paymentTransaction.findUnique({
      where: { gatewayReference: input.gatewayPaymentId },
      include: { order: true },
    });
    if (existingRef) {
      if (existingRef.paymentAttemptId === attempt.id) {
        return {
          alreadyConfirmed: true,
          order: existingRef.order,
          transaction: existingRef,
        };
      }
      throw new ConflictException('Gateway payment reference already consumed');
    }

    const cartSnap = attempt.cartSnapshot as any;
    const addrSnap = attempt.addressSnapshot as any;

    const orderNumber = `ORD-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

    const result = await this.prisma.$transaction(async (tx) => {
      // Atomic claim to eliminate concurrent duplicate callback race conditions
      const claim = await tx.paymentAttempt.updateMany({
        where: {
          id: attempt.id,
          status: { in: ['INITIATED', 'PENDING'] },
        },
        data: {
          status: 'VERIFIED',
          gatewayPaymentId: input.gatewayPaymentId,
          verifiedAt: new Date(),
        },
      });

      if (claim.count === 0) {
        const current = await tx.paymentAttempt.findUnique({
          where: { id: attempt.id },
          include: { transaction: { include: { order: true } } },
        });
        if (current?.status === 'VERIFIED' && current.transaction?.order) {
          return {
            alreadyConfirmed: true,
            order: current.transaction.order,
            transaction: current.transaction,
          };
        }
        throw new ConflictException(
          'Payment attempt was modified concurrently and cannot be confirmed',
        );
      }

      // Allocate active stock reservations atomically inside the SAME transaction
      const reservations = await tx.stockReservation.findMany({
        where: {
          checkoutSession: attempt.checkoutSession,
          status: 'ACTIVE',
        },
      });
      if (reservations.length === 0) {
        throw new ConflictException(
          'Active stock reservation missing or expired during payment confirmation',
        );
      }
      for (const res of reservations) {
        if (res.expiresAt < new Date()) {
          throw new ConflictException('Stock reservation expired prior to capture');
        }
        await tx.stockReservation.update({
          where: { id: res.id },
          data: { status: 'ALLOCATED' },
        });
        await tx.inventoryItem.update({
          where: { id: res.inventoryItemId },
          data: {
            onHand: { decrement: res.quantity },
            reserved: { decrement: res.quantity },
          },
        });
        await tx.stockMovement.create({
          data: {
            inventoryItemId: res.inventoryItemId,
            type: 'ALLOCATION',
            quantityDelta: -res.quantity,
            referenceType: 'ORDER',
            referenceId: orderNumber,
            reason: 'Confirmed prepaid order inventory allocation',
          },
        });
      }

      const order = await tx.order.create({
        data: {
          orderNumber,
          userId: attempt.userId,
          status: 'CONFIRMED',
          paymentStatus: 'PAID',
          paymentType: 'PREPAID',
          paymentMethod: attempt.paymentMethod,
          currencyCode: attempt.currencyCode,
          exchangeRate: cartSnap.exchangeRate || 1,
          countryCode: addrSnap.countryCode || 'IN',
          subtotal: cartSnap.subtotal || 0,
          discountAmount: cartSnap.discountAmount || 0,
          taxAmount: cartSnap.taxAmount || 0,
          shippingAmount: cartSnap.shippingAmount || 0,
          dutyEstimateAmount: cartSnap.dutyEstimateAmount || 0,
          totalAmount: attempt.amount,
          couponCode: cartSnap.couponCode || null,
          invoiceNumber,
          invoiceGeneratedAt: new Date(),
          items: {
            create: (cartSnap.items || []).map((i: any) => ({
              productId: i.productId,
              variantId: i.variantId || null,
              sku: i.sku,
              productName: i.name,
              variantTitle: i.variantTitle || null,
              imageUrl: i.imageUrl || null,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              taxRate: cartSnap.taxRatePct ?? 18,
              taxAmount:
                cartSnap.taxMode === 'TAX_INCLUSIVE'
                  ? Number(
                      (
                        ((i.lineTotal || 0) * (cartSnap.taxRatePct ?? 18)) /
                        (100 + (cartSnap.taxRatePct ?? 18))
                      ).toFixed(2),
                    )
                  : Number(
                      (((i.lineTotal || 0) * (cartSnap.taxRatePct ?? 18)) / 100).toFixed(2),
                    ),
              totalAmount: i.lineTotal,
            })),
          },
          addresses: {
            create: [
              {
                type: 'SHIPPING',
                fullName: addrSnap.fullName,
                phone: addrSnap.phone,
                addressLine1: addrSnap.addressLine1,
                addressLine2: addrSnap.addressLine2 || null,
                city: addrSnap.city,
                state: addrSnap.state,
                postalCode: addrSnap.postalCode,
                countryCode: addrSnap.countryCode,
              },
              {
                type: 'BILLING',
                fullName: addrSnap.fullName,
                phone: addrSnap.phone,
                addressLine1: addrSnap.addressLine1,
                addressLine2: addrSnap.addressLine2 || null,
                city: addrSnap.city,
                state: addrSnap.state,
                postalCode: addrSnap.postalCode,
                countryCode: addrSnap.countryCode,
              },
            ],
          },
          statusHistory: {
            create: {
              status: 'CONFIRMED',
              comment: `Prepaid payment verified via ${attempt.gatewayCode} (${attempt.paymentMethod})`,
            },
          },
        },
        include: { items: true, addresses: true },
      });

      const transaction = await tx.paymentTransaction.create({
        data: {
          orderId: order.id,
          paymentAttemptId: attempt.id,
          gatewayCode: attempt.gatewayCode,
          paymentMethod: attempt.paymentMethod,
          gatewayReference: input.gatewayPaymentId,
          amount: attempt.amount,
          currencyCode: attempt.currencyCode,
          status: 'CAPTURED',
          signatureValid: true,
          rawPayload: { gatewayOrderId: attempt.gatewayOrderId },
        },
      });

      // Clear customer cart items
      if (cartSnap.id) {
        await tx.cartItem.deleteMany({ where: { cartId: cartSnap.id } });
        await tx.cart.update({
          where: { id: cartSnap.id },
          data: { couponCode: null },
        });
      }

      // Coupon redemption increment (only when coupon won rather than an overriding promotion)
      if (cartSnap.couponCode && cartSnap.discountSource !== 'PROMOTION') {
        const coupon = await tx.coupon.findUnique({
          where: { code: cartSnap.couponCode },
        });
        if (coupon) {
          await tx.coupon.update({
            where: { id: coupon.id },
            data: { usedCount: { increment: 1 } },
          });
          await tx.couponRedemption.create({
            data: {
              couponId: coupon.id,
              userId: attempt.userId,
              orderNumber,
              discountAmount: cartSnap.discountAmount || 0,
            },
          });
        }
      }

      // Increment product sales counts
      for (const item of cartSnap.items || []) {
        await tx.product.update({
          where: { id: item.productId },
          data: { salesCount: { increment: item.quantity } },
        });
      }

      // Award loyalty points
      const loyalty = await tx.loyaltyAccount.findUnique({
        where: { userId: attempt.userId },
      });
      if (loyalty) {
        const pts = Math.max(10, Math.floor((cartSnap.subtotalInr || 0) / 100) * 5);
        await tx.loyaltyAccount.update({
          where: { id: loyalty.id },
          data: {
            pointsBalance: { increment: pts },
            lifetimePoints: { increment: pts },
          },
        });
        await tx.loyaltyTransaction.create({
          data: {
            loyaltyAccountId: loyalty.id,
            pointsDelta: pts,
            reason: `Prepaid order ${orderNumber}`,
            referenceId: order.id,
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: attempt.userId,
          type: 'ORDER',
          title: `Order ${orderNumber} Confirmed`,
          message: `Prepaid payment of ${attempt.currencyCode} ${attempt.amount} received. Invoice ${invoiceNumber} is ready.`,
          linkUrl: `/account/orders/${orderNumber}`,
        },
      });

      return { alreadyConfirmed: false, order, transaction };
    });

    return result;
  }

  async markPaymentFailed(attemptId: string, reason: string, expectedUserId?: string) {
    const attempt = await this.prisma.paymentAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt) throw new NotFoundException('Payment attempt not found');
    if (expectedUserId && attempt.userId !== expectedUserId) {
      throw new ForbiddenException('Access denied for this payment attempt');
    }
    if (attempt.status === 'VERIFIED') {
      throw new ConflictException('Payment already verified');
    }

    const updated = await this.prisma.paymentAttempt.update({
      where: { id: attemptId },
      data: {
        status: 'FAILED',
        failureReason: reason || 'Payment declined or cancelled by user',
      },
    });

    await this.inventory.releaseReservationsForSession(
      attempt.checkoutSession,
      `Prepaid payment failed: ${reason}`,
    );

    return updated;
  }

  async handleWebhook(
    gatewayCode: string,
    rawBody: string,
    signature: string,
    payload: any,
    rzpSignature = '',
  ) {
    let normalizedPayload = payload || {};
    let sigOk = false;

    if (gatewayCode.toUpperCase() === 'RAZORPAY' && rzpSignature) {
      const rzpCreds = await this.getRazorpayCredentials();
      const whSecret =
        rzpCreds?.webhookSecret ||
        (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim() ||
        this.getGatewayWebhookSecret('RAZORPAY');
      sigOk = this.crypto.verifyHmacSha256(rawBody, rzpSignature, whSecret);

      const rpPay = payload?.payload?.payment?.entity;
      const rpRefund = payload?.payload?.refund?.entity;
      const rpEvt = String(payload?.event || '');
      if (rpPay) {
        normalizedPayload = {
          eventId: payload?.payload?.payment?.entity?.id
            ? `${rpEvt}:${payload.payload.payment.entity.id}`
            : undefined,
          event:
            rpEvt === 'order.paid' || rpEvt === 'payment.captured'
              ? 'payment.captured'
              : rpEvt === 'payment.failed'
                ? 'payment.failed'
                : rpEvt,
          gatewayOrderId: rpPay.order_id,
          gatewayPaymentId: rpPay.id,
          amount: rpPay.amount !== undefined ? Number(rpPay.amount) / 100 : undefined,
          currencyCode: rpPay.currency,
          reason: rpPay.error_description || rpPay.error_reason,
        };
      } else if (rpRefund) {
        normalizedPayload = {
          eventId: `${rpEvt}:${rpRefund.id}`,
          event: rpEvt,
          refundNumber: rpRefund.notes?.refundNumber,
          gatewayRefundRef: rpRefund.id,
          reason: rpRefund.notes?.reason,
        };
      }
    } else {
      const secret = this.getGatewayWebhookSecret(gatewayCode);
      sigOk = Boolean(
        signature && this.crypto.verifyHmacSha256(rawBody, signature, secret),
      );
    }

    if (!sigOk) {
      await this.prisma.systemLog.create({
        data: {
          level: 'WARN',
          module: 'WEBHOOKS',
          message: `Rejected spoofed webhook signature for ${gatewayCode}`,
          context: { event: normalizedPayload?.event },
        },
      });
      throw new ForbiddenException('Webhook signature verification failed');
    }

    const inboundEventId =
      normalizedPayload.eventId?.trim() ||
      `${normalizedPayload.event}:${normalizedPayload.gatewayOrderId || normalizedPayload.attemptId || normalizedPayload.gatewayPaymentId || this.crypto.sha256(rawBody).slice(0, 12)}`;
    const existingEvt = await this.prisma.inboundWebhookEvent.findUnique({
      where: {
        provider_eventId: {
          provider: gatewayCode.toUpperCase(),
          eventId: inboundEventId,
        },
      },
    });
    if (!existingEvt) {
      await this.prisma.inboundWebhookEvent.create({
        data: {
          provider: gatewayCode.toUpperCase(),
          category: 'PAYMENT',
          eventId: inboundEventId,
          signatureValid: true,
          status: 'PROCESSED',
          payload: normalizedPayload as any,
          processedAt: new Date(),
        },
      }).catch(() => undefined);
    }

    const attempt = normalizedPayload.attemptId
      ? await this.prisma.paymentAttempt.findUnique({ where: { id: normalizedPayload.attemptId } })
      : normalizedPayload.gatewayOrderId
        ? await this.prisma.paymentAttempt.findUnique({
            where: { gatewayOrderId: normalizedPayload.gatewayOrderId },
          })
        : null;

    if (!attempt && normalizedPayload.event !== 'refund.processed' && normalizedPayload.event !== 'refund.failed') {
      return { ignored: true };
    }
    if (attempt && attempt.gatewayCode.toUpperCase() !== gatewayCode.toUpperCase()) {
      throw new ForbiddenException('Gateway mismatch on webhook payload');
    }

    if (attempt && normalizedPayload.event === 'payment.pending') {
      if (attempt.status === 'VERIFIED') {
        return { ignored: true, status: 'VERIFIED' };
      }
      const updated = await this.prisma.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: 'PENDING', failureReason: null },
      });
      return { status: updated.status, orderConfirmed: false };
    }

    if (attempt && normalizedPayload.event === 'payment.captured') {
      const paymentRef =
        normalizedPayload.gatewayPaymentId ||
        attempt.gatewayPaymentId ||
        `pay_${attempt.gatewayCode.toLowerCase()}_${attempt.id.slice(0, 8)}`;

      const captureSig = this.computeCaptureSignature({
        gatewayCode: attempt.gatewayCode,
        gatewayOrderId: attempt.gatewayOrderId || '',
        gatewayPaymentId: paymentRef,
        amount: attempt.amount.toString(),
        currencyCode: attempt.currencyCode,
      });

      return this.verifyAndConfirmPrepaidOrder({
        attemptId: attempt.id,
        gatewayPaymentId: paymentRef,
        signature: captureSig,
        reportedAmount: normalizedPayload.amount,
        reportedCurrency: normalizedPayload.currencyCode,
      });
    }

    if (attempt && normalizedPayload.event === 'payment.failed') {
      return this.markPaymentFailed(
        attempt.id,
        normalizedPayload.reason || 'Gateway reported payment failure',
      );
    }

    if (normalizedPayload.event === 'refund.processed' || normalizedPayload.event === 'refund.failed') {
      const targetRefund = normalizedPayload.refundId
        ? await this.prisma.refund.findUnique({ where: { id: normalizedPayload.refundId } })
        : normalizedPayload.refundNumber
          ? await this.prisma.refund.findUnique({ where: { refundNumber: normalizedPayload.refundNumber } })
          : null;
      if (!targetRefund) {
        return { ignored: true, reason: 'Refund record not found' };
      }
      return this.applyVerifiedRefundGatewayOutcome({
        refundId: targetRefund.id,
        outcome: normalizedPayload.event === 'refund.processed' ? 'PROCESSED' : 'FAILED',
        gatewayRef: normalizedPayload.gatewayRefundRef || normalizedPayload.gatewayRef,
        failureReason: normalizedPayload.reason,
        actorEmail: `webhook:${gatewayCode.toLowerCase()}`,
      });
    }

    return { received: true };
  }

  /**
   * Non-production dev/staging server-side gateway callback simulator.
   * Never exposes secrets or capture signatures to the browser; signs and invokes handleWebhook strictly on the server.
   */
  async dispatchSandboxGatewayCallback(
    userId: string,
    body: {
      attemptId: string;
      event: 'payment.captured' | 'payment.pending' | 'payment.failed';
      reason?: string;
    },
  ) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Sandbox gateway simulator is disabled in production');
    }

    const attempt = await this.prisma.paymentAttempt.findUnique({
      where: { id: body.attemptId },
    });
    if (!attempt) throw new NotFoundException('Payment attempt not found');
    if (attempt.userId !== userId) {
      throw new ForbiddenException('Access denied for this payment attempt');
    }

    const payload = {
      event: body.event,
      attemptId: attempt.id,
      gatewayOrderId: attempt.gatewayOrderId || undefined,
      gatewayPaymentId: `pay_sbx_${attempt.id.slice(0, 8)}`,
      amount: Number(attempt.amount),
      currencyCode: attempt.currencyCode,
      reason: body.reason,
    };
    const rawBody = JSON.stringify(payload);
    const sig = this.crypto.computeHmacSha256(
      rawBody,
      this.getGatewayWebhookSecret(attempt.gatewayCode),
    );

    return this.handleWebhook(attempt.gatewayCode, rawBody, sig, payload);
  }

  // ==================== ADMIN PAYMENTS & REFUNDS ====================

  async adminListPayments() {
    const [transactions, attempts, settlements, disputes] = await Promise.all([
      this.prisma.paymentTransaction.findMany({
        include: {
          order: { select: { orderNumber: true, status: true, userId: true } },
          paymentRefunds: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.paymentAttempt.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.settlement.findMany({
        include: { records: true },
        orderBy: { settledAt: 'desc' },
      }),
      this.prisma.paymentDispute.findMany({
        include: {
          transaction: {
            select: {
              gatewayCode: true,
              gatewayReference: true,
              order: { select: { orderNumber: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { transactions, attempts, settlements, disputes, prepaidOnlyEnforced: true };
  }

  async adminInitiateRefund(
    adminId: string,
    actorEmail: string,
    body: {
      orderId: string;
      amount: number;
      reason: string;
      type?: 'FULL' | 'PARTIAL';
      idempotencyKey?: string;
    },
  ) {
    if (body.idempotencyKey) {
      const existingByKey = await this.prisma.refund.findUnique({
        where: { idempotencyKey: body.idempotencyKey },
      });
      if (existingByKey) return existingByKey;
    }

    const order = await this.prisma.order.findUnique({
      where: { id: body.orderId },
      include: { paymentTransactions: true, refunds: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const txRecord = order.paymentTransactions.find(
      (t) =>
        t.signatureValid &&
        (t.status === 'CAPTURED' || t.status === 'PARTIALLY_REFUNDED'),
    );
    if (!txRecord) {
      throw new BadRequestException(
        'Cannot create refund: no verified prepaid payment transaction found for this order',
      );
    }

    const alreadyCommitted = order.refunds
      .filter((r) => !['REJECTED', 'FAILED'].includes(r.status))
      .reduce((s, r) => s + Number(r.amount), 0);

    const reqAmt = Number(body.amount);
    if (!Number.isFinite(reqAmt) || reqAmt <= 0 || alreadyCommitted + reqAmt > Number(txRecord.amount)) {
      throw new BadRequestException('Refund amount exceeds remaining captured balance');
    }

    const refundNumber = `REF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    // Dispatch live Razorpay refund API if original payment is a real Razorpay payment ID
    let rzpRefundRes: any = null;
    if (
      txRecord.gatewayCode === 'RAZORPAY' &&
      txRecord.gatewayReference?.startsWith('pay_') &&
      !txRecord.gatewayReference.startsWith('pay_sbx_')
    ) {
      const rzpCreds = await this.getRazorpayCredentials();
      if (rzpCreds) {
        rzpRefundRes = await this.callRazorpayApi(
          'POST',
          `/payments/${encodeURIComponent(txRecord.gatewayReference)}/refund`,
          rzpCreds,
          {
            amount: Math.round(reqAmt * 100),
            notes: {
              refundNumber,
              orderNumber: order.orderNumber,
              reason: body.reason,
            },
          },
        );
      }
    }

    const refund = await this.prisma.$transaction(async (tx) => {
      const ref = await tx.refund.create({
        data: {
          orderId: order.id,
          refundNumber,
          idempotencyKey: body.idempotencyKey || null,
          amount: reqAmt,
          currencyCode: order.currencyCode,
          type: body.type || (reqAmt >= Number(order.totalAmount) ? 'FULL' : 'PARTIAL'),
          status: 'PROCESSING',
          gatewayRef: rzpRefundRes?.id || null,
          reason: body.reason,
          approvedBy: adminId,
          attemptCount: 1,
          lastAttemptAt: new Date(),
        },
      });

      await tx.paymentRefund.create({
        data: {
          paymentTransactionId: txRecord.id,
          refundId: ref.id,
          amount: reqAmt,
          currencyCode: order.currencyCode,
          status: 'PROCESSING',
          gatewayRefundRef: rzpRefundRes?.id || null,
          reason: body.reason,
        },
      });

      await tx.notification.create({
        data: {
          userId: order.userId,
          type: 'PAYMENT',
          title: `Refund ${refundNumber} Initiated`,
          message: `Prepaid refund of ${order.currencyCode} ${reqAmt} has been submitted and is awaiting gateway confirmation.`,
          linkUrl: `/account/refunds`,
        },
      });

      return ref;
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'REFUND_INITIATED',
      resource: 'refunds',
      resourceId: refund.id,
      afterData: {
        refundNumber: refund.refundNumber,
        amount: Number(refund.amount),
        status: refund.status,
        gatewayRefundRef: rzpRefundRes?.id || null,
      },
    });

    if (rzpRefundRes?.status === 'processed' && rzpRefundRes?.id) {
      return this.applyVerifiedRefundGatewayOutcome({
        refundId: refund.id,
        outcome: 'PROCESSED',
        gatewayRef: rzpRefundRes.id,
        adminUserId: adminId,
        actorEmail,
      });
    }

    return refund;
  }

  async applyVerifiedRefundGatewayOutcome(params: {
    refundId: string;
    outcome: 'PROCESSED' | 'FAILED';
    gatewayRef?: string;
    failureReason?: string;
    adminUserId?: string;
    actorEmail: string;
  }) {
    const refund = await this.prisma.refund.findUnique({
      where: { id: params.refundId },
      include: { order: { include: { paymentTransactions: true, refunds: true } } },
    });
    if (!refund) throw new NotFoundException('Refund not found');

    if (refund.status === 'PROCESSED') {
      return refund;
    }
    if (!['PENDING_APPROVAL', 'APPROVED', 'PROCESSING'].includes(refund.status)) {
      throw new ConflictException(`Refund in status ${refund.status} cannot be reconciled`);
    }

    if (params.outcome === 'FAILED') {
      const failed = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.refund.updateMany({
          where: { id: refund.id, status: refund.status },
          data: {
            status: 'FAILED',
            failureReason: params.failureReason?.trim() || 'Gateway rejected or timed out refund request',
            lastAttemptAt: new Date(),
          },
        });
        if (claimed.count === 0) {
          throw new ConflictException('Concurrent refund state modification');
        }
        await tx.paymentRefund.updateMany({
          where: { refundId: refund.id },
          data: { status: 'FAILED' },
        });
        return tx.refund.findUnique({ where: { id: refund.id } });
      });

      await this.audit.log({
        adminUserId: params.adminUserId,
        actorEmail: params.actorEmail,
        action: 'REFUND_FAILED',
        resource: 'refunds',
        resourceId: refund.id,
        afterData: { status: 'FAILED', failureReason: failed?.failureReason },
      });
      return failed;
    }

    const gwRef = params.gatewayRef?.trim();
    if (!gwRef || gwRef.length < 4) {
      throw new BadRequestException('Verified gateway refund reference is required to mark refund processed');
    }

    const txRecord = refund.order.paymentTransactions.find(
      (t) =>
        t.signatureValid &&
        (t.status === 'CAPTURED' || t.status === 'PARTIALLY_REFUNDED'),
    );
    if (!txRecord) {
      throw new BadRequestException('No verified captured payment transaction attached to order');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.refund.updateMany({
        where: { id: refund.id, status: refund.status },
        data: {
          status: 'PROCESSED',
          gatewayRef: gwRef,
          failureReason: null,
          processedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        return tx.refund.findUnique({ where: { id: refund.id } });
      }

      await tx.paymentRefund.updateMany({
        where: { refundId: refund.id },
        data: {
          status: 'PROCESSED',
          gatewayRefundRef: gwRef,
          processedAt: new Date(),
        },
      });

      const processedSum = refund.order.refunds
        .filter((r) => r.id === refund.id || r.status === 'PROCESSED')
        .reduce((s, r) => s + Number(r.amount), 0);
      const fullyRefunded = processedSum >= Number(txRecord.amount);

      await tx.paymentTransaction.update({
        where: { id: txRecord.id },
        data: { status: fullyRefunded ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
      });

      await tx.order.update({
        where: { id: refund.orderId },
        data: {
          status: fullyRefunded ? 'REFUNDED' : refund.order.status,
          paymentStatus: fullyRefunded ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
        },
      });

      await tx.notification.create({
        data: {
          userId: refund.order.userId,
          type: 'PAYMENT',
          title: `Refund ${refund.refundNumber} Completed`,
          message: `Prepaid refund of ${refund.currencyCode} ${Number(refund.amount)} verified by gateway (Ref: ${gwRef}).`,
          linkUrl: `/account/refunds`,
        },
      });

      return tx.refund.findUnique({ where: { id: refund.id } });
    });

    await this.audit.log({
      adminUserId: params.adminUserId,
      actorEmail: params.actorEmail,
      action: 'REFUND_CONFIRMED',
      resource: 'refunds',
      resourceId: refund.id,
      afterData: { status: 'PROCESSED', gatewayRef: gwRef },
    });

    return updated;
  }

  async adminRetryFailedRefund(adminId: string, actorEmail: string, refundId: string) {
    const existing = await this.prisma.refund.findUnique({
      where: { id: refundId },
      include: { order: { include: { paymentTransactions: true } } },
    });
    if (!existing) throw new NotFoundException('Refund not found');
    if (existing.status !== 'FAILED') {
      throw new BadRequestException('Only FAILED refunds can be retried');
    }
    const txRecord = existing.order.paymentTransactions.find(
      (t) =>
        t.signatureValid &&
        (t.status === 'CAPTURED' || t.status === 'PARTIALLY_REFUNDED'),
    );
    if (!txRecord) {
      throw new BadRequestException('Cannot retry refund without verified captured payment');
    }

    const retried = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.refund.update({
        where: { id: refundId },
        data: {
          status: 'PROCESSING',
          failureReason: null,
          attemptCount: { increment: 1 },
          lastAttemptAt: new Date(),
        },
      });
      await tx.paymentRefund.updateMany({
        where: { refundId },
        data: { status: 'PROCESSING' },
      });
      return updated;
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'REFUND_RETRIED',
      resource: 'refunds',
      resourceId: refundId,
      afterData: { attemptCount: retried.attemptCount, status: retried.status },
    });
    return retried;
  }
}
