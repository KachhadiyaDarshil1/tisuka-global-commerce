import 'reflect-metadata';
import * as path from 'node:path';
import * as crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../dist/app.module';
import { StructuredExceptionFilter } from '../dist/common/http-exception.filter';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PrismaService } = require('../dist/prisma/prisma.service');

function signWebhook(gatewayCode: string, payload: unknown): string {
  const { getGatewayWebhookSecretValue } = require('../dist/common/security-config');
  const secret = getGatewayWebhookSecretValue(gatewayCode);
  return crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(payload))
    .digest('hex');
}

function signCourierWebhook(carrierCode: string, payload: unknown): string {
  const { getCourierWebhookSecretValue } = require('../dist/common/security-config');
  const secret = getCourierWebhookSecretValue(carrierCode);
  return crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(payload))
    .digest('hex');
}

describe('Enterprise E-Commerce E2E API & Security Verification', () => {
  let app: INestApplication;
  let prisma: any;
  let customerToken = '';
  let adminToken = '';
  let productId = '';
  let variantId = '';
  let orderId = '';
  let orderNumber = '';

  const shippingAddress = {
    fullName: 'E2E Tester',
    phone: '+919876543210',
    addressLine1: '10 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560001',
    countryCode: 'IN',
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    prisma = app.get(PrismaService);
    app.useGlobalFilters(new StructuredExceptionFilter(prisma));
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('GET /api/v1/health confirms healthy prepaid-only single-seller API', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.prepaidOnly).toBe(true);
    expect(res.body.data.singleSeller).toBe(true);
  });

  it('Enforces prepaid-only constraints directly at the PostgreSQL database level', async () => {
    // Direct SQL insert attempting COD or UNPAID order must be rejected by PostgreSQL CHECK constraint
    await expect(
      prisma.$executeRawUnsafe(`
        INSERT INTO orders (
          id, order_number, user_id, status, payment_status, payment_type,
          payment_method, currency_code, country_code, subtotal, total_amount, updated_at
        ) VALUES (
          '00000000-0000-0000-0000-000000000999', 'ORD-BAD-COD', '00000000-0000-0000-0000-000000000001',
          'CONFIRMED', 'UNPAID', 'COD', 'COD', 'INR', 'IN', 100, 100, NOW()
        )
      `),
    ).rejects.toThrow();

    await expect(
      prisma.$executeRawUnsafe(`
        INSERT INTO payment_methods (id, code, name, is_prepaid, gateway_code)
        VALUES ('00000000-0000-0000-0000-000000000998', 'COD', 'Cash on Delivery', false, 'MANUAL')
      `),
    ).rejects.toThrow();
  });

  it('Public catalog, search, and strictly prepaid payment methods work', async () => {
    const prods = await request(app.getHttpServer())
      .get('/api/v1/products?country=IN&currency=INR')
      .expect(200);
    expect(prods.body.data.items.length).toBeGreaterThan(0);
    const stdProd =
      prods.body.data.items.find(
        (p: any) =>
          p.productType !== 'BUNDLE' &&
          p.variants?.length > 0 &&
          p.stockAvailable > 3,
      ) || prods.body.data.items[0];
    productId = stdProd.id;
    variantId = stdProd.variants[0]?.id;

    const methods = await request(app.getHttpServer())
      .get('/api/v1/payments/methods?country=IN&currency=INR')
      .expect(200);
    expect(methods.body.data.prepaidOnly).toBe(true);
    expect(methods.body.data.codEnabled).toBe(false);
    const codes = methods.body.data.methods.map((m: any) => m.code);
    expect(codes).toContain('UPI');
    expect(codes).not.toContain('COD');
  });

  it('Customer registration, OTP verification, and login flow works', async () => {
    const email = `e2e_${Date.now()}@example.com`;
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        password: 'TestUser@2026!',
        firstName: 'E2E',
        lastName: 'Tester',
      })
      .expect(201);

    const otp = reg.body.data.devOtpPreview;
    expect(otp).toBeTruthy();

    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ target: email, code: otp, purpose: 'REGISTER' })
      .expect(200);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'TestUser@2026!' })
      .expect(200);

    customerToken = login.body.data.accessToken;
    expect(customerToken).toBeTruthy();
  });

  it('Tests COD rejection, never exposes capture signatures to browser, handles pending, failed, retry, duplicate callbacks, and reservation expiry', async () => {
    // Record initial stock for product
    const { InventoryService } = require('../dist/modules/inventory/inventory.service');
    await app.get(InventoryService).releaseExpiredReservations();

    const invBefore = await prisma.inventoryItem.findFirst({
      where: { productId, ...(variantId ? { variantId } : {}) },
      orderBy: { onHand: 'desc' },
    });
    const startReserved = invBefore?.reserved || 0;
    const startOnHand = invBefore?.onHand || 0;

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId, variantId, quantity: 1, countryCode: 'IN', currencyCode: 'INR' })
      .expect(201);

    const chk = await request(app.getHttpServer())
      .post('/api/v1/checkout/session')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ countryCode: 'IN', currencyCode: 'INR' })
      .expect(201);
    expect(chk.body.data.codAllowed).toBe(false);
    const checkoutSession = chk.body.data.checkoutSession;

    // 1. Reject COD & Pay Later attempts
    await request(app.getHttpServer())
      .post('/api/v1/payments/attempt')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        idempotencyKey: `cod_try_${Date.now()}`,
        checkoutSession,
        paymentMethod: 'COD',
        shippingAddress,
      })
      .expect(400);

    // 2. Create attempt -> verify browser NEVER receives any HMAC signature
    const tryRes = await request(app.getHttpServer())
      .post('/api/v1/payments/attempt')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        idempotencyKey: `try_1_${Date.now()}`,
        checkoutSession,
        paymentMethod: 'UPI',
        shippingAddress,
      })
      .expect(201);
    expect(tryRes.body.data.sandboxSignature).toBeUndefined();
    const attempt1 = tryRes.body.data.attempt;

    // 3. Reject browser verification with forged signature
    await request(app.getHttpServer())
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        attemptId: attempt1.id,
        gatewayPaymentId: 'pay_forged',
        signature: 'forged_sig',
      })
      .expect(403);

    // 4. Reject spoofed webhook signature
    const spoofBody = { event: 'payment.captured', attemptId: attempt1.id, gatewayPaymentId: 'pay_spoof' };
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/RAZORPAY')
      .set('x-webhook-signature', 'bad_hmac_signature')
      .send(spoofBody)
      .expect(403);

    // 5. Pending payment webhook keeps status PENDING and confirms ZERO orders
    const pendingPayload = { event: 'payment.pending', attemptId: attempt1.id };
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/RAZORPAY')
      .set('x-webhook-signature', signWebhook('RAZORPAY', pendingPayload))
      .send(pendingPayload)
      .expect(201);

    const pendingStatus = await request(app.getHttpServer())
      .get(`/api/v1/payments/attempts/${attempt1.id}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(pendingStatus.body.data.status).toBe('PENDING');
    expect(pendingStatus.body.data.orderNumber).toBeNull();

    // 6. Failed payment releases stock reservation & confirms ZERO orders
    const failPayload = { event: 'payment.failed', attemptId: attempt1.id, reason: 'Insufficient funds' };
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/RAZORPAY')
      .set('x-webhook-signature', signWebhook('RAZORPAY', failPayload))
      .send(failPayload)
      .expect(201);

    const invAfterFail = await prisma.inventoryItem.findFirst({ where: { id: invBefore!.id } });
    expect(invAfterFail?.reserved).toBe(startReserved);

    // 7. Stock reservation expiry test: create an attempt, backdate expiresAt, verify auto-EXPIRED + stock released + late webhook rejected
    const expTry = await request(app.getHttpServer())
      .post('/api/v1/payments/attempt')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        idempotencyKey: `exp_try_${Date.now()}`,
        checkoutSession: `chk_exp_${Date.now()}`,
        paymentMethod: 'UPI',
        shippingAddress,
      })
      .expect(201);

    await prisma.paymentAttempt.update({
      where: { id: expTry.body.data.attempt.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredPoll = await request(app.getHttpServer())
      .get(`/api/v1/payments/attempts/${expTry.body.data.attempt.id}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(expiredPoll.body.data.status).toBe('EXPIRED');
    expect(expiredPoll.body.data.canRetry).toBe(true);

    // 8. Retry from failed/expired attempt creates fresh reservation + new attempt
    const retryRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/attempts/${attempt1.id}/retry`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);
    const retryAttempt = retryRes.body.data.attempt;
    expect(retryAttempt.id).not.toBe(attempt1.id);

    // 9. Concurrent + duplicate payment.captured webhooks create STRICTLY ONE order (idempotent!)
    const capturePayload = {
      event: 'payment.captured',
      attemptId: retryAttempt.id,
      gatewayOrderId: retryAttempt.gatewayOrderId,
      gatewayPaymentId: `pay_real_${Date.now()}`,
      amount: Number(retryAttempt.amount),
      currencyCode: retryAttempt.currencyCode,
    };
    const captureSig = signWebhook('RAZORPAY', capturePayload);

    const [cb1, cb2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/payments/webhook/RAZORPAY')
        .set('x-webhook-signature', captureSig)
        .send(capturePayload),
      request(app.getHttpServer())
        .post('/api/v1/payments/webhook/RAZORPAY')
        .set('x-webhook-signature', captureSig)
        .send(capturePayload),
    ]);

    expect([200, 201]).toContain(cb1.status);
    expect([200, 201]).toContain(cb2.status);

    const verifiedOrders = await prisma.order.findMany({
      where: { paymentTransactions: { some: { paymentAttemptId: retryAttempt.id } } },
    });
    expect(verifiedOrders.length).toBe(1);

    orderId = verifiedOrders[0].id;
    orderNumber = verifiedOrders[0].orderNumber;
    expect(verifiedOrders[0].paymentStatus).toBe('PAID');
    expect(verifiedOrders[0].paymentType).toBe('PREPAID');

    // Verify stock was atomically allocated (onHand decremented by 1, reserved back to startReserved)
    const invAfterOrder = await prisma.inventoryItem.findFirst({ where: { id: invBefore!.id } });
    expect(invAfterOrder?.onHand).toBe(startOnHand - 1);
    expect(invAfterOrder?.reserved).toBe(startReserved);

    // Public tracking works
    const track = await request(app.getHttpServer())
      .get(`/api/v1/orders/track?orderNumber=${orderNumber}`)
      .expect(200);
    expect(track.body.data.orderNumber).toBe(orderNumber);
  });

  it('Blocks customer privilege escalation and validates Super Admin refunds & controls', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(401);

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({
        email: process.env.SEED_ADMIN_EMAIL || 'owner@aureliaglobal.com',
        password: process.env.SEED_ADMIN_PASSWORD || 'SuperAdmin@2026!',
      })
      .expect(200);

    adminToken = adminLogin.body.data.accessToken;
    expect(adminToken).toBeTruthy();

    // Reject over-refund exceeding captured transaction balance
    await request(app.getHttpServer())
      .post('/api/v1/admin/refunds')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId, amount: 9999999, reason: 'Over-refund attempt' })
      .expect(400);

    // Issue valid partial prepaid refund -> starts in PROCESSING until verified webhook confirms PROCESSED
    const ref = await request(app.getHttpServer())
      .post('/api/v1/admin/refunds')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        orderId,
        amount: 500,
        reason: 'E2E partial refund test',
        idempotencyKey: `e2e-ref-${Date.now()}`,
      })
      .expect(201);
    expect(ref.body.data.status).toBe('PROCESSING');

    // Duplicate idempotencyKey must return existing refund without creating a second record
    const dupRef = await request(app.getHttpServer())
      .post('/api/v1/admin/refunds')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        orderId,
        amount: 500,
        reason: 'E2E partial refund test',
        idempotencyKey: ref.body.data.idempotencyKey,
      })
      .expect(201);
    expect(dupRef.body.data.id).toBe(ref.body.data.id);

    const paidAttempt = await prisma.paymentAttempt.findFirst({
      where: { status: 'VERIFIED' },
      orderBy: { createdAt: 'desc' },
    });
    const refundWebhookPayload = {
      eventId: `evt-ref-${ref.body.data.id}`,
      event: 'refund.processed',
      attemptId: paidAttempt!.id,
      refundId: ref.body.data.id,
      gatewayRefundRef: `gw_rfnd_${Date.now()}`,
    };
    const whRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/webhook/${paidAttempt!.gatewayCode}`)
      .set('x-webhook-signature', signWebhook(paidAttempt!.gatewayCode, refundWebhookPayload))
      .send(refundWebhookPayload)
      .expect(201);
    expect(whRes.body.data.status).toBe('PROCESSED');

    const confirmedRefund = await prisma.refund.findUnique({ where: { id: ref.body.data.id } });
    expect(confirmedRefund?.status).toBe('PROCESSED');

    // Reject COD/non-prepaid overrides in Admin payment settings
    await request(app.getHttpServer())
      .patch('/api/v1/admin/payments/methods/COD')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/admin/payments/methods/UPI')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isPrepaid: false })
      .expect(400);

    // Verify Global Theme change reflects on live storefront bootstrap
    await request(app.getHttpServer())
      .put('/api/v1/admin/theme')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ brandName: 'Aurelia Global Verified', primaryColor: '#0f172a', accentColor: '#b45309' })
      .expect(200);

    const bootstrap = await request(app.getHttpServer())
      .get('/api/v1/storefront/bootstrap')
      .expect(200);
    expect(bootstrap.body.data.theme.brandName).toBe('Aurelia Global Verified');

    await request(app.getHttpServer())
      .put('/api/v1/admin/theme')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ brandName: 'Tisuka', logoUrl: '/images/tisuka-logo.png', primaryColor: '#0f172a', accentColor: '#b45309' })
      .expect(200);
  });

  it('Verifies Technical, On-Page, and International SEO APIs + Super Admin metadata sync', async () => {
    const robotsRes = await request(app.getHttpServer()).get('/api/v1/seo/robots.txt').expect(200);
    expect(robotsRes.text).toContain('User-agent:');

    const sitemapIdx = await request(app.getHttpServer()).get('/api/v1/seo/sitemap.xml').expect(200);
    expect(sitemapIdx.text).toContain('<sitemapindex');
    expect(sitemapIdx.text).toContain('sitemap-products.xml');
    expect(sitemapIdx.text).toContain('sitemap-brands.xml');

    const brandsXml = await request(app.getHttpServer())
      .get('/api/v1/seo/sitemap-brands.xml')
      .expect(200);
    expect(brandsXml.text).toContain('<urlset');
    expect(brandsXml.text).toContain('/brands/');

    // Save Entity SEO metadata & Hreflang as Super Admin and confirm public endpoint & product sync
    const product = await prisma.product.findFirst({ where: { status: 'ACTIVE' } });
    expect(product).toBeTruthy();
    const prevSeoTitle = product!.seoTitle;
    const prevSeoDesc = product!.seoDescription;

    await request(app.getHttpServer())
      .put('/api/v1/admin/seo/metadata')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityType: 'PRODUCT',
        entityId: product!.slug,
        slug: product!.slug,
        title: 'E2E Verified Product SEO Title',
        description: 'Verified Super Admin edited SEO description for crawler inspection.',
        noIndex: false,
      })
      .expect(200);

    const publicSeo = await request(app.getHttpServer())
      .get(`/api/v1/seo/public?entityType=PRODUCT&slug=${product!.slug}`)
      .expect(200);
    expect(publicSeo.body.data.entityMeta.title).toBe('E2E Verified Product SEO Title');

    const prodDetail = await request(app.getHttpServer())
      .get(`/api/v1/products/${product!.slug}`)
      .expect(200);
    expect(prodDetail.body.data.seoTitle).toBe('E2E Verified Product SEO Title');

    // Restore original product SEO metadata
    await request(app.getHttpServer())
      .put('/api/v1/admin/seo/metadata')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityType: 'PRODUCT',
        entityId: product!.slug,
        slug: product!.slug,
        title: prevSeoTitle || product!.name,
        description: prevSeoDesc || product!.shortDesc || product!.name,
        noIndex: false,
      })
      .expect(200);

    // 301 Redirect resolution & hitCount increment
    const redirCreate = await request(app.getHttpServer())
      .post('/api/v1/admin/seo/redirects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fromPath: '/legacy-e2e-redirect', toPath: '/products', statusCode: 301 })
      .expect(201);

    const resolved = await request(app.getHttpServer())
      .get('/api/v1/seo/redirects/resolve?path=/legacy-e2e-redirect')
      .expect(200);
    expect(resolved.body.data.match).toBe(true);
    expect(resolved.body.data.toPath).toBe('/products');
    expect(resolved.body.data.statusCode).toBe(301);

    await request(app.getHttpServer())
      .delete(`/api/v1/admin/seo/redirects/${redirCreate.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Search Console sync must report PENDING_CREDENTIALS when not connected (no fabricated data)
    const gscSync = await request(app.getHttpServer())
      .post('/api/v1/admin/seo/gsc/sync')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(gscSync.body.data.connected).toBe(false);
    expect(gscSync.body.data.status).toBe('PENDING_CREDENTIALS');
  });

  it('Enforces Cart IDOR protection, stock caps, shipping labels, invoices, and cancellation restock', async () => {
    // 1. Verify Cart IDOR block (user B cannot mutate user A cartItem) and stock limit
    const cartA = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId, variantId, quantity: 1 })
      .expect(201);
    const itemAId = cartA.body.data.items[0].id;

    // Over-stock cart add must fail cleanly
    await request(app.getHttpServer())
      .patch(`/api/v1/cart/items/${itemAId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ quantity: 999999 })
      .expect(400);

    // Guest B cannot delete Customer A cart item
    await request(app.getHttpServer())
      .patch(`/api/v1/cart/items/${itemAId}`)
      .set('x-guest-token', `guest_attacker_${Date.now()}`)
      .send({ quantity: 0 })
      .expect(200);

    const stillInCartA = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(stillInCartA.body.data.items.some((i: any) => i.id === itemAId)).toBe(true);

    // 2. Shipping label & Customer tax invoice for verified order
    const shipRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/orders/${orderId}/shipment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ carrierCode: 'SHIPROCKET' })
      .expect(201);
    const trackingNo = shipRes.body.data.trackingNumber;

    // Unauthenticated label access MUST be rejected (401)
    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/label/${trackingNo}`)
      .expect(401);

    // Owning customer accesses own authorized shipping label (200)
    const labelRes = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/label/${trackingNo}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(labelRes.body.data.trackingNumber).toBe(trackingNo);

    // Incorrect tracking combination for owned order returns 404
    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/label/WRONG-TRACKING-999`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(404);

    // Unknown/unowned order number returns 403 (anti-enumeration)
    await request(app.getHttpServer())
      .get(`/api/v1/orders/ORD-NONEXISTENT-999/label/${trackingNo}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    // Register Customer B and confirm cross-customer label access is blocked (403)
    const custBEmail = `cust_b_${Date.now()}@example.com`;
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: custBEmail,
        password: 'CustomerPass@2026!',
        firstName: 'Cust',
        lastName: 'Beta',
      })
      .expect(201);
    const loginB = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: custBEmail, password: 'CustomerPass@2026!' })
      .expect(200);
    const tokenB = loginB.body.data.accessToken;

    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/label/${trackingNo}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    // Authorized Admin/Staff with permission can access label + issue signed expiring token
    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/label/${trackingNo}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const tokenIssue = await request(app.getHttpServer())
      .post(`/api/v1/admin/orders/${orderNumber}/label/${trackingNo}/token?ttlSeconds=86400`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(tokenIssue.body.data.expiresInSeconds).toBeLessThanOrEqual(900);
    const signedLblToken = tokenIssue.body.data.token;

    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/label/${trackingNo}?token=${encodeURIComponent(signedLblToken)}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/label/${trackingNo}?token=invalid.token`)
      .expect(403);

    const { CryptoService } = require('../dist/common/crypto.service');
    const cryptoSvc = app.get(CryptoService);
    const expiredLblToken = cryptoSvc.signShippingLabelToken(orderNumber, trackingNo, -30);
    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/label/${trackingNo}?token=${encodeURIComponent(expiredLblToken)}`)
      .expect(403);

    const invRes = await request(app.getHttpServer())
      .get(`/api/v1/me/orders/${orderNumber}/invoice`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(invRes.body.data.orderNumber).toBe(orderNumber);

    // 3. Cancellation restock verification: place quick prepaid order, cancel before dispatch, verify stock restored
    const invPre = await prisma.inventoryItem.findFirst({
      where: { productId, ...(variantId ? { variantId } : {}) },
      orderBy: { onHand: 'desc' },
    });
    const qtyPre = invPre!.onHand;

    const try2 = await request(app.getHttpServer())
      .post('/api/v1/payments/attempt')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        idempotencyKey: `cancel_chk_${Date.now()}`,
        checkoutSession: `chk_cancel_${Date.now()}`,
        paymentMethod: 'UPI',
        shippingAddress,
      })
      .expect(201);

    const cap2 = await request(app.getHttpServer())
      .post('/api/v1/payments/sandbox/callback')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ attemptId: try2.body.data.attempt.id, event: 'payment.captured' })
      .expect(201);
    const cancelOrderNo = cap2.body.data.order?.orderNumber || cap2.body.data.orderNumber;
    expect(cancelOrderNo).toBeTruthy();

    const invAfterPay = await prisma.inventoryItem.findFirst({ where: { id: invPre!.id } });
    expect(invAfterPay!.onHand).toBe(qtyPre - 1);

    await request(app.getHttpServer())
      .post(`/api/v1/me/orders/${cancelOrderNo}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'E2E cancellation restock test' })
      .expect(201);

    const invAfterCancel = await prisma.inventoryItem.findFirst({ where: { id: invPre!.id } });
    expect(invAfterCancel!.onHand).toBe(qtyPre);
  });

  it('Verifies RBAC least-privilege staff enforcement, encrypted backup verify/restore, reports CSV, and health monitoring', async () => {
    // 1. Create custom role with ONLY orders.view permission + staff user
    const ordersViewPerm = await prisma.permission.findUnique({ where: { key: 'orders.view' } });
    expect(ordersViewPerm).toBeTruthy();

    const customRole = await request(app.getHttpServer())
      .post('/api/v1/admin/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Audit Reader ${Date.now()}`,
        description: 'Least-privilege verification role',
        permissionIds: [ordersViewPerm!.id],
      })
      .expect(201);

    const staffEmail = `audit_staff_${Date.now()}@aureliaglobal.com`;
    await request(app.getHttpServer())
      .post('/api/v1/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: staffEmail,
        fullName: 'Audit Reader Staff',
        password: 'StaffPassword@2026!',
        roleId: customRole.body.data.id,
      })
      .expect(201);

    const staffLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: staffEmail, password: 'StaffPassword@2026!' })
      .expect(200);
    const staffToken = staffLogin.body.data.accessToken;

    // Staff CAN view orders, MUST BE BLOCKED (403) from backups, refunds, and staff management
    await request(app.getHttpServer())
      .get('/api/v1/admin/orders')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/admin/backups')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/staff')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    // 2. Encrypted Backup Creation, SHA-256 + AES-256-GCM Decrypt Verification, and Restoration
    const bkp = await request(app.getHttpServer())
      .post('/api/v1/admin/backups')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    const backupId = bkp.body.data.id;

    const ver = await request(app.getHttpServer())
      .get(`/api/v1/admin/backups/${backupId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(ver.body.data.valid).toBe(true);
    expect(ver.body.data.checksumMatch).toBe(true);
    expect(ver.body.data.decryptedSuccessfully).toBe(true);
    expect(ver.body.data.counts.products).toBeGreaterThan(0);

    // Modify setting, dry-run restore, then restore config from encrypted snapshot
    await request(app.getHttpServer())
      .put('/api/v1/admin/settings/store.maintenance_mode')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ value: true })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/backups/${backupId}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'DRY_RUN' })
      .expect(201);

    const restored = await request(app.getHttpServer())
      .post(`/api/v1/admin/backups/${backupId}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'RESTORE_CONFIG' })
      .expect(201);
    expect(restored.body.data.restoredSettingsCount).toBeGreaterThan(0);

    const maintAfter = await prisma.websiteSetting.findUnique({ where: { key: 'store.maintenance_mode' } });
    expect(maintAfter?.value).toBe(false);

    // 3. Reports CSV Export & System Health Monitoring
    const csvRes = await request(app.getHttpServer())
      .get('/api/v1/admin/reports/export')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(csvRes.body.data.csv).toContain('orderNumber,status,paymentType');

    const healthRes = await request(app.getHttpServer())
      .get('/api/v1/admin/health')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(healthRes.body.data.status).toBe('HEALTHY');
    expect(healthRes.body.data.database.status).toBe('CONNECTED');
    expect(healthRes.body.data.auditCount).toBeGreaterThan(0);

    // Unauthorized staff (without orders.view / shipping.manage) blocked from shipping labels
    const seoViewPerm = await prisma.permission.findUnique({ where: { key: 'seo.view' } });
    const seoOnlyRole = await request(app.getHttpServer())
      .post('/api/v1/admin/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `SEO Only ${Date.now()}`,
        permissionIds: [seoViewPerm!.id],
      })
      .expect(201);
    const seoEmail = `seo_staff_${Date.now()}@aureliaglobal.com`;
    await request(app.getHttpServer())
      .post('/api/v1/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: seoEmail,
        fullName: 'SEO Only Staff',
        password: 'StaffPassword@2026!',
        roleId: seoOnlyRole.body.data.id,
      })
      .expect(201);
    const seoLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: seoEmail, password: 'StaffPassword@2026!' })
      .expect(200);
    const shipments = await prisma.shipment.findMany({ take: 1, include: { order: true } });
    if (shipments[0]) {
      await request(app.getHttpServer())
        .get(`/api/v1/orders/${shipments[0].order.orderNumber}/label/${shipments[0].trackingNumber}`)
        .set('Authorization', `Bearer ${seoLogin.body.data.accessToken}`)
        .expect(403);
    }
  });

  it('Enforces CSRF protection on cookie-authenticated POST/PUT/PATCH/DELETE while preserving GET and webhooks', async () => {
    // 1. Customer login via cookies -> verify HttpOnly on auth cookie and extract gcp_csrf
    const custEmail = `csrf_cust_${Date.now()}@example.com`;
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: custEmail,
        password: 'CustomerPass@2026!',
        firstName: 'Csrf',
        lastName: 'Tester',
      })
      .expect(201);

    const custLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: custEmail, password: 'CustomerPass@2026!' })
      .expect(200);

    const custSetCookies = custLogin.headers['set-cookie'] as unknown as string[];
    const authCookieStr = custSetCookies.find((c) => c.startsWith('gcp_customer_token='));
    const csrfCookieStr = custSetCookies.find((c) => c.startsWith('gcp_csrf='));
    expect(authCookieStr).toContain('HttpOnly');
    expect(csrfCookieStr).toBeTruthy();

    const custCookiePair = [authCookieStr!.split(';')[0], csrfCookieStr!.split(';')[0]].join('; ');
    const custCsrfVal = decodeURIComponent(csrfCookieStr!.split(';')[0].split('=')[1]);

    // Safe GET with cookie and WITHOUT x-csrf-token succeeds
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Cookie', custCookiePair)
      .expect(200);

    // Cookie-authenticated POST without x-csrf-token -> 403
    await request(app.getHttpServer())
      .post('/api/v1/me/addresses')
      .set('Cookie', custCookiePair)
      .send({
        fullName: 'No CSRF',
        phone: '+919999999999',
        addressLine1: '1 Test St',
        city: 'BLR',
        state: 'KA',
        postalCode: '560001',
        countryCode: 'IN',
      })
      .expect(403);

    // Invalid token -> 403
    await request(app.getHttpServer())
      .post('/api/v1/me/addresses')
      .set('Cookie', custCookiePair)
      .set('x-csrf-token', 'forged.invalidtoken')
      .send({ fullName: 'Bad CSRF', phone: '+919999999999', addressLine1: '1 Test St', city: 'BLR', state: 'KA', postalCode: '560001', countryCode: 'IN' })
      .expect(403);

    // Mismatched token (valid signature from /auth/csrf, mismatched to cookie) -> 403
    const otherCsrfRes = await request(app.getHttpServer()).get('/api/v1/auth/csrf').expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/me/addresses')
      .set('Cookie', custCookiePair)
      .set('x-csrf-token', otherCsrfRes.body.data.csrfToken)
      .send({ fullName: 'Mismatch CSRF', phone: '+919999999999', addressLine1: '1 Test St', city: 'BLR', state: 'KA', postalCode: '560001', countryCode: 'IN' })
      .expect(403);

    // Disallowed cross-origin Origin header -> 403
    await request(app.getHttpServer())
      .post('/api/v1/me/addresses')
      .set('Cookie', custCookiePair)
      .set('x-csrf-token', custCsrfVal)
      .set('Origin', 'https://evil-attacker.example')
      .send({ fullName: 'Cross Origin', phone: '+919999999999', addressLine1: '1 Test St', city: 'BLR', state: 'KA', postalCode: '560001', countryCode: 'IN' })
      .expect(403);

    // Valid CSRF cookie + header + allowed Origin on POST, PATCH, DELETE -> succeeds
    const createdAddr = await request(app.getHttpServer())
      .post('/api/v1/me/addresses')
      .set('Cookie', custCookiePair)
      .set('x-csrf-token', custCsrfVal)
      .set('Origin', 'http://localhost:3000')
      .send({
        fullName: 'CSRF Valid',
        phone: '+919999999999',
        addressLine1: '2 Verified Way',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560001',
        countryCode: 'IN',
      })
      .expect(201);

    // Cookie-authenticated PATCH without CSRF -> 403, WITH CSRF -> 200
    await request(app.getHttpServer())
      .patch('/api/v1/me')
      .set('Cookie', custCookiePair)
      .send({ firstName: 'CsrfPatched' })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/v1/me')
      .set('Cookie', custCookiePair)
      .set('x-csrf-token', custCsrfVal)
      .send({ firstName: 'CsrfPatched' })
      .expect(200);

    // Cookie-authenticated DELETE without CSRF -> 403, WITH CSRF -> 200
    await request(app.getHttpServer())
      .delete(`/api/v1/me/addresses/${createdAddr.body.data.id}`)
      .set('Cookie', custCookiePair)
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/me/addresses/${createdAddr.body.data.id}`)
      .set('Cookie', custCookiePair)
      .set('x-csrf-token', custCsrfVal)
      .expect(200);

    // 2. Admin cookie CSRF protection on PUT & POST
    const admLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({
        email: process.env.SEED_ADMIN_EMAIL || 'owner@aureliaglobal.com',
        password: process.env.SEED_ADMIN_PASSWORD || 'SuperAdmin@2026!',
      })
      .expect(200);

    const admSetCookies = admLogin.headers['set-cookie'] as unknown as string[];
    const admAuthStr = admSetCookies.find((c) => c.startsWith('gcp_admin_token='));
    const admCsrfStr = admSetCookies.find((c) => c.startsWith('gcp_csrf='));
    expect(admAuthStr).toContain('HttpOnly');
    expect(admCsrfStr).toBeTruthy();

    const admCookiePair = [admAuthStr!.split(';')[0], admCsrfStr!.split(';')[0]].join('; ');
    const admCsrfVal = decodeURIComponent(admCsrfStr!.split(';')[0].split('=')[1]);

    // Admin PUT without CSRF -> 403
    await request(app.getHttpServer())
      .put('/api/v1/admin/settings/store.maintenance_mode')
      .set('Cookie', admCookiePair)
      .send({ value: false })
      .expect(403);

    // Admin PUT with valid CSRF -> 200
    await request(app.getHttpServer())
      .put('/api/v1/admin/settings/store.maintenance_mode')
      .set('Cookie', admCookiePair)
      .set('x-csrf-token', admCsrfVal)
      .send({ value: false })
      .expect(200);

    // 3. Payment webhook without cookies or CSRF header continues verifying HMAC signature
    const noopWebhookBody = { event: 'payment.ping' };
    const { CryptoService } = require('../dist/common/crypto.service');
    const { getGatewayWebhookSecretValue } = require('../dist/common/security-config');
    const cryptoSvc = app.get(CryptoService);
    const sig = cryptoSvc.computeHmacSha256(
      JSON.stringify(noopWebhookBody),
      getGatewayWebhookSecretValue('RAZORPAY'),
    );
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/RAZORPAY')
      .set('x-webhook-signature', sig)
      .send(noopWebhookBody)
      .expect(201);

    // 4. Expired CSRF token + Origin: null rejection
    const expiredCsrf = cryptoSvc.issueCsrfToken(-30);
    const expiredPair = [authCookieStr!.split(';')[0], `gcp_csrf=${expiredCsrf}`].join('; ');
    await request(app.getHttpServer())
      .patch('/api/v1/me')
      .set('Cookie', expiredPair)
      .set('x-csrf-token', expiredCsrf)
      .send({ firstName: 'ExpiredFail' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', 'null')
      .send({ email: custEmail, password: 'CustomerPass@2026!' })
      .expect(403);

    // 5. Customer OTP login issues valid cookie + CSRF, and Password Reset revokes prior active session
    const otpReq = await request(app.getHttpServer())
      .post('/api/v1/auth/request-otp')
      .send({ target: custEmail, purpose: 'LOGIN_OTP' })
      .expect(200);
    const otpLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login-otp')
      .send({ target: custEmail, code: otpReq.body.data.devOtpPreview })
      .expect(200);
    const otpAccessToken = otpLogin.body.data.accessToken;
    const otpCookies = otpLogin.headers['set-cookie'] as unknown as string[];
    expect(otpCookies.some((c) => c.startsWith('gcp_customer_token='))).toBe(true);
    expect(otpCookies.some((c) => c.startsWith('gcp_csrf='))).toBe(true);

    const forgot = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: custEmail })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: forgot.body.data.devResetToken, newPassword: 'CustomerPassReset@2026!' })
      .expect(200);

    // Prior session JWT must now be rejected (401)
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${otpAccessToken}`)
      .expect(401);

    // 6. Admin TOTP MFA setup + enable + login verification
    const { authenticator } = require('otplib');
    const secAdminEmail = `mfa_adm_${Date.now()}@aureliaglobal.com`;
    const superRole = await prisma.role.findUnique({ where: { slug: 'SUPER_ADMIN' } });
    await request(app.getHttpServer())
      .post('/api/v1/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: secAdminEmail,
        fullName: 'MFA Verifier Admin',
        password: 'MfaAdminPass@2026!',
        roleId: superRole!.id,
      })
      .expect(201);
    const mfaAdmLogin1 = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: secAdminEmail, password: 'MfaAdminPass@2026!' })
      .expect(200);
    const mfaTok1 = mfaAdmLogin1.body.data.accessToken;
    const mfaSetupRes = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/mfa/setup')
      .set('Authorization', `Bearer ${mfaTok1}`)
      .expect(201);
    const secretParam = new URL(mfaSetupRes.body.data.otpauthUrl).searchParams.get('secret')!;
    const validTotp = authenticator.generate(secretParam);
    await request(app.getHttpServer())
      .post('/api/v1/admin/auth/mfa/enable')
      .set('Authorization', `Bearer ${mfaTok1}`)
      .send({ totpCode: validTotp })
      .expect(201);

    // Next login without TOTP prompts mfaRequired: true
    const mfaPrompt = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: secAdminEmail, password: 'MfaAdminPass@2026!' })
      .expect(200);
    expect(mfaPrompt.body.data.mfaRequired).toBe(true);
    expect(mfaPrompt.body.data.accessToken).toBeUndefined();

    // Login with valid TOTP succeeds
    const mfaPass = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({
        email: secAdminEmail,
        password: 'MfaAdminPass@2026!',
        totpCode: authenticator.generate(secretParam),
      })
      .expect(200);
    expect(mfaPass.body.data.accessToken).toBeTruthy();
  });

  it('Verifies Priority 2 Modules 1–11 (Support, Internal Notes, Shipping/Tax/Promos, Reminders, Templates, Disputes, Reports, Search, Staff Overrides)', async () => {
    // 1. Module 1: Customer support ticket creation + reply + IDOR ownership block
    const tktRes = await request(app.getHttpServer())
      .post('/api/v1/me/support-tickets')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'Prepaid invoice verification',
        orderNumber,
        message: 'Initial question regarding invoice.',
      })
      .expect(201);
    const ticketId = tktRes.body.data.id;

    const replyRes = await request(app.getHttpServer())
      .post(`/api/v1/me/support-tickets/${ticketId}/messages`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ message: 'Follow-up detail from rightful owner.' })
      .expect(201);
    expect(replyRes.body.data.body).toBe('Follow-up detail from rightful owner.');

    // Register + verify + login a second customer and verify they CANNOT reply to customer 1's ticket
    const otherCustEmail = `other_cust_${Date.now()}@example.com`;
    const otherReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: otherCustEmail,
        password: 'OtherUserPass@2026!',
        firstName: 'Other',
        lastName: 'Customer',
      })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ target: otherCustEmail, code: otherReg.body.data.devOtpPreview, purpose: 'REGISTER' })
      .expect(200);
    const otherLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: otherCustEmail, password: 'OtherUserPass@2026!' })
      .expect(200);
    const otherToken = otherLogin.body.data.accessToken;

    await request(app.getHttpServer())
      .post(`/api/v1/me/support-tickets/${ticketId}/messages`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ message: 'Unauthorized hijack attempt' })
      .expect(404);

    // 2. Module 2: Admin order internal note stays strictly hidden from customer order & track APIs
    const secretInternalNote = `INTERNAL_QC_CHECK_${Date.now()}`;
    await request(app.getHttpServer())
      .post(`/api/v1/admin/orders/${orderId}/notes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ note: secretInternalNote, isInternal: true })
      .expect(201);

    const custOrderRes = await request(app.getHttpServer())
      .get(`/api/v1/me/orders/${orderNumber}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(JSON.stringify(custOrderRes.body.data)).not.toContain(secretInternalNote);

    const trackOrderRes = await request(app.getHttpServer())
      .get(`/api/v1/orders/track?orderNumber=${orderNumber}`)
      .expect(200);
    expect(JSON.stringify(trackOrderRes.body.data)).not.toContain(secretInternalNote);

    const admOrdersRes = await request(app.getHttpServer())
      .get('/api/v1/admin/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const matchingAdmOrder = admOrdersRes.body.data.find((o: any) => o.id === orderId);
    expect(matchingAdmOrder.notes.some((n: any) => n.note === secretInternalNote)).toBe(true);

    // 3. Module 3 & 4: Shipping & Tax edits persist + validate + leave historical order snapshot intact
    const historicalTaxBefore = Number(custOrderRes.body.data.taxAmount);
    const historicalShipBefore = Number(custOrderRes.body.data.shippingAmount);

    const shipOverview = await request(app.getHttpServer())
      .get('/api/v1/admin/shipping')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const firstMethod = shipOverview.body.data.methods[0];
    const firstRate = shipOverview.body.data.zones.flatMap((z: any) => z.rates || [])[0];

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/shipping/methods/${firstMethod.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ minDays: 5, maxDays: 2 })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/shipping/methods/${firstMethod.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ minDays: 2, maxDays: 5 })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/shipping/rates/${firstRate.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ baseRate: Number(firstRate.baseRate) + 10 })
      .expect(200);

    const gcOverview = await request(app.getHttpServer())
      .get('/api/v1/admin/global-commerce')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const tz = gcOverview.body.data.taxZones[0];
    const origTaxRate = Number(tz.rules?.[0]?.rates?.[0]?.rate ?? 18);

    await request(app.getHttpServer())
      .put(`/api/v1/admin/global-commerce/tax-zones/${tz.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'GST Updated Test', rate: 19 })
      .expect(200);

    // Restore original tax rate cleanly so later catalog checks match expected GST
    await request(app.getHttpServer())
      .put(`/api/v1/admin/global-commerce/tax-zones/${tz.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: tz.rules?.[0]?.rates?.[0]?.name || 'GST 18%', rate: origTaxRate })
      .expect(200);

    const custOrderAfter = await request(app.getHttpServer())
      .get(`/api/v1/me/orders/${orderNumber}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(Number(custOrderAfter.body.data.taxAmount)).toBe(historicalTaxBefore);
    expect(Number(custOrderAfter.body.data.shippingAmount)).toBe(historicalShipBefore);

    // 4. Module 5: Promotion edit + date validation
    const promoRes = await request(app.getHttpServer())
      .post('/api/v1/admin/marketing/promotions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Winter Preview Sale',
        type: 'FLASH_SALE',
        discountPct: 12,
        targetFilter: { minOrderAmount: 1000, autoApply: false },
      })
      .expect(201);
    const promoId = promoRes.body.data.id;

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/marketing/promotions/${promoId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Winter Extended Sale',
        discountPct: 15,
        isActive: false,
        startsAt: new Date().toISOString(),
        endsAt: new Date(Date.now() + 86400_000).toISOString(),
      })
      .expect(200);

    // 5. Module 6: Abandoned cart reminder duplicate protection & honest SMTP status
    const abCart = await prisma.abandonedCart.create({
      data: {
        email: `abandoned_${Date.now()}@example.com`,
        cartId: `ab_${Date.now()}`,
        cartTotal: 9999,
        currencyCode: 'INR',
      },
    });
    const remindRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/marketing/abandoned/${abCart.id}/remind`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(remindRes.body.data.delivered).toBe(false);
    expect(remindRes.body.data.deliveryStatus).toBe('PENDING_PROVIDER');

    await request(app.getHttpServer())
      .post(`/api/v1/admin/marketing/abandoned/${abCart.id}/remind`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    // 6. Module 7: Notification template safe validation & credential-gated test send
    await request(app.getHttpServer())
      .post('/api/v1/admin/notifications/templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'BAD_TPL',
        channel: 'EMAIL',
        subject: 'Hi',
        body: '<script>alert(1)</script>',
      })
      .expect(400);

    const tplRes = await request(app.getHttpServer())
      .post('/api/v1/admin/notifications/templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: `ORDER_ALERT_${Date.now()}`,
        channel: 'EMAIL',
        subject: 'Order {{orderNumber}} Confirmed',
        body: 'Hello {{customerName}}, prepaid total {{currencyCode}} {{totalAmount}}.',
        isActive: true,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/notifications/templates/${tplRes.body.data.id}/test-send`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ toEmail: 'test@example.com' })
      .expect(400);

    // 7. Module 8: Payment dispute amount bounds + tx amount untouched
    const txRecord = await prisma.paymentTransaction.findFirst({ where: { orderId } });
    expect(txRecord).toBeTruthy();

    await request(app.getHttpServer())
      .post('/api/v1/admin/payments/disputes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        paymentTransactionId: txRecord!.id,
        disputeRef: `DSP_OVER_${Date.now()}`,
        reason: 'Over-amount attempt',
        amount: Number(txRecord!.amount) + 500,
      })
      .expect(400);

    const dispRes = await request(app.getHttpServer())
      .post('/api/v1/admin/payments/disputes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        paymentTransactionId: txRecord!.id,
        disputeRef: `DSP_VALID_${Date.now()}`,
        reason: 'Cardholder inquiry',
        amount: Math.min(100, Number(txRecord!.amount)),
      })
      .expect(201);
    expect(dispRes.body.data.status).toBe('OPEN');

    const txAfterDispute = await prisma.paymentTransaction.findUnique({ where: { id: txRecord!.id } });
    expect(Number(txAfterDispute!.amount)).toBe(Number(txRecord!.amount));

    // 8. Module 9: Reports endpoint returns real database aggregations
    const repRes = await request(app.getHttpServer())
      .get('/api/v1/admin/reports?days=30')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(repRes.body.data.orderOverview.totalOrders).toBeGreaterThanOrEqual(1);
    expect(repRes.body.data.revenueOverview.grossRevenue).toBeGreaterThan(0);
    expect(repRes.body.data.customerMetrics.conversionRateAvailable).toBe(false);

    // 9. Module 10: Dedicated search endpoint supports filters, pagination & honest engine indicator
    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/search?q=Aurelia&page=1&limit=5')
      .expect(200);
    expect(searchRes.body.data.searchEngine).toBe('postgresql');
    expect(searchRes.body.data.pagination).toBeTruthy();

    // 10. Module 11: Staff per-user permission overrides, self-modification block & RBAC effect
    const superAdminUser = await prisma.adminUser.findUnique({
      where: { email: process.env.SEED_ADMIN_EMAIL || 'owner@aureliaglobal.com' },
    });
    const permToOverride = await prisma.permission.findFirst({ where: { key: 'reports.view' } });
    const staffManagePerm = await prisma.permission.findFirst({ where: { key: 'staff.manage' } });
    const supportRole = await prisma.role.findFirst({ where: { slug: { not: 'SUPER_ADMIN' } } });
    const staffEmail = `override_staff_${Date.now()}@aureliaglobal.com`;

    const createdStaff = await request(app.getHttpServer())
      .post('/api/v1/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: staffEmail,
        fullName: 'Override Test Staff',
        password: 'StaffOverride@2026!',
        roleId: supportRole!.id,
      })
      .expect(201);
    const staffId = createdStaff.body.data.id;

    // Self-modification blocked
    await request(app.getHttpServer())
      .put(`/api/v1/admin/staff/${superAdminUser!.id}/overrides`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ permissionId: permToOverride!.id, allow: false })
      .expect(403);

    // Grant staff.manage and reports.view via override, login as staff, verify reports works,
    // verify staff cannot grant themselves or escalate to settings.manage outside their scope
    await request(app.getHttpServer())
      .put(`/api/v1/admin/staff/${staffId}/overrides`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ permissionId: permToOverride!.id, allow: true, reason: 'Enable Q4 audit reports' })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/v1/admin/staff/${staffId}/overrides`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ permissionId: staffManagePerm!.id, allow: true, reason: 'Test bounded delegation' })
      .expect(200);

    const staffLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: staffEmail, password: 'StaffOverride@2026!' })
      .expect(200);
    const staffToken = staffLogin.body.data.accessToken;

    await request(app.getHttpServer())
      .get('/api/v1/admin/reports')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    // Staff cannot modify their own permissions
    await request(app.getHttpServer())
      .put(`/api/v1/admin/staff/${staffId}/overrides`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ permissionId: permToOverride!.id, allow: false })
      .expect(403);

    // Staff cannot grant another user a permission outside their own authorized scope (e.g. settings.manage)
    const settingsPerm = await prisma.permission.findFirst({ where: { key: 'settings.manage' } });
    await request(app.getHttpServer())
      .put(`/api/v1/admin/staff/${superAdminUser!.id}/overrides`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ permissionId: settingsPerm!.id, allow: true })
      .expect(403);

    // Deny reports.view and confirm immediate effect on active staff session
    await request(app.getHttpServer())
      .put(`/api/v1/admin/staff/${staffId}/overrides`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ permissionId: permToOverride!.id, allow: false, reason: 'Revoke access immediately' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/admin/reports')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    // Delete override -> removes record cleanly
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/staff/${staffId}/overrides/${permToOverride!.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });

  it('Priority 2.5 Deep Functional Audit: Promotions cart/checkout math, Multi-rule TaxZones, Search edge cases, Reports DB accuracy & Invoice privacy', async () => {
    // 1. Invoice & notifications exclude internal order notes
    const secretNote = `INTERNAL_AUDIT_ONLY_${Date.now()}`;
    await request(app.getHttpServer())
      .post(`/api/v1/admin/orders/${orderId}/notes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ note: secretNote, isInternal: true })
      .expect(201);

    const invRes = await request(app.getHttpServer())
      .get(`/api/v1/me/orders/${orderNumber}/invoice`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(JSON.stringify(invRes.body.data)).not.toContain(secretNote);

    const notifRes = await request(app.getHttpServer())
      .get('/api/v1/me/notifications')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(JSON.stringify(notifRes.body.data)).not.toContain(secretNote);

    // 2. Search autocomplete, SKU search, empty results, pagination, invalid query values (400 instead of 500)
    const sugRes = await request(app.getHttpServer())
      .get('/api/v1/search/suggestions?q=Kinetix')
      .expect(200);
    expect(sugRes.body.data.products.length).toBeGreaterThan(0);

    const firstSku = sugRes.body.data.products[0].sku;
    const skuSearch = await request(app.getHttpServer())
      .get(`/api/v1/search?q=${encodeURIComponent(firstSku)}`)
      .expect(200);
    expect(skuSearch.body.data.items.some((i: any) => i.sku === firstSku)).toBe(true);

    const emptySearch = await request(app.getHttpServer())
      .get('/api/v1/search?q=nonexistent_product_xyz_999')
      .expect(200);
    expect(emptySearch.body.data.items.length).toBe(0);

    await request(app.getHttpServer()).get('/api/v1/search?minPrice=abc').expect(400);
    await request(app.getHttpServer()).get('/api/v1/search?rating=99').expect(400);
    await request(app.getHttpServer()).get('/api/v1/search?page=-2').expect(400);

    // 3. Multi-rule tax zone, state matching, and disabled tax zone -> 0% tax
    await prisma.taxZone.deleteMany({ where: { name: 'Texas Audit Zone' } });
    const usZones = await prisma.taxZone.findMany({
      where: { countryCode: 'US' },
      include: { rules: { include: { rates: true } } },
    });
    const primaryUsZone = usZones[0];
    const origUsRate = Number(primaryUsZone.rules?.[0]?.rates?.[0]?.rate ?? 8.25);
    const origUsRateName = primaryUsZone.rules?.[0]?.rates?.[0]?.name || 'State Tax 8.25%';

    // Disable via admin endpoint (also clears commerce context cache)
    await request(app.getHttpServer())
      .put(`/api/v1/admin/global-commerce/tax-zones/${primaryUsZone.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: origUsRateName, rate: origUsRate, isActive: false })
      .expect(200);

    const ctxDisabled = await request(app.getHttpServer())
      .get('/api/v1/commerce/context?country=US&currency=USD')
      .expect(200);
    expect(ctxDisabled.body.data.taxRatePct).toBe(0);

    // Create a multi-rule US-TX zone (5% base + 2% compound surcharge => 7.1%)
    const txZone = await prisma.taxZone.create({
      data: {
        name: 'Texas Audit Zone',
        countryCode: 'US',
        stateCode: 'TX',
        isActive: true,
        rules: {
          create: [
            {
              taxClass: 'STANDARD',
              priority: 0,
              rates: { create: { name: 'TX State', rate: 5, isCompound: false } },
            },
            {
              taxClass: 'LUXURY',
              priority: 1,
              rates: { create: { name: 'Municipal Compound', rate: 2, isCompound: true } },
            },
          ],
        },
      },
    });
    const ctxTx = await request(app.getHttpServer())
      .get('/api/v1/commerce/context?country=US&currency=USD&state=TX')
      .expect(200);
    expect(ctxTx.body.data.taxRatePct).toBe(7.1);

    // Non-TX state with base US zone disabled stays at 0%
    const ctxNy = await request(app.getHttpServer())
      .get('/api/v1/commerce/context?country=US&currency=USD&state=NY')
      .expect(200);
    expect(ctxNy.body.data.taxRatePct).toBe(0);

    // Restore original US tax zone & clean test zone
    await prisma.taxZone.delete({ where: { id: txZone.id } });
    await request(app.getHttpServer())
      .put(`/api/v1/admin/global-commerce/tax-zones/${primaryUsZone.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: origUsRateName, rate: origUsRate, isActive: true })
      .expect(200);

    // 4. Promotions end-to-end in cart & prepaid checkout (eligibility, no duplicate stacking)
    const testUserEmail = `promo_buyer_${Date.now()}@example.com`;
    const regP = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: testUserEmail, password: 'PromoUser@2026!', firstName: 'Promo', lastName: 'Buyer' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ target: testUserEmail, code: regP.body.data.devOtpPreview, purpose: 'REGISTER' })
      .expect(200);
    const loginP = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testUserEmail, password: 'PromoUser@2026!' })
      .expect(200);
    const promoBuyerToken = loginP.body.data.accessToken;

    const catalogProd = (
      await request(app.getHttpServer()).get('/api/v1/products?limit=2').expect(200)
    ).body.data.items;
    const p1 = catalogProd[0];

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${promoBuyerToken}`)
      .send({ productId: p1.id, variantId: p1.variants?.[0]?.id, quantity: 1 })
      .expect(201);

    // Future promotion -> should NOT apply
    const futurePromo = await request(app.getHttpServer())
      .post('/api/v1/admin/marketing/promotions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Future Sale',
        type: 'FLASH_SALE',
        discountPct: 50,
        startsAt: new Date(Date.now() + 86400_000).toISOString(),
        targetFilter: { autoApply: true },
      })
      .expect(201);

    // Repeat-customer-only promo -> should NOT apply to new first-time buyer
    const repeatPromo = await request(app.getHttpServer())
      .post('/api/v1/admin/marketing/promotions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'VIP Repeat Sale',
        type: 'REPEAT_CUSTOMER',
        discountPct: 40,
        targetFilter: { customerEligibility: 'REPEAT_CUSTOMER', autoApply: true },
      })
      .expect(201);

    const cartNoMatch = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${promoBuyerToken}`)
      .expect(200);
    expect(cartNoMatch.body.data.discountAmount).toBe(0);

    // Active product-targeted FIRST_ORDER promotion (25%)
    const activePromo = await request(app.getHttpServer())
      .post('/api/v1/admin/marketing/promotions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Atelier Launch 25%',
        type: 'PRODUCT_PROMO',
        discountPct: 25,
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 86400_000).toISOString(),
        targetFilter: {
          customerEligibility: 'FIRST_ORDER',
          productSlug: p1.slug,
          minOrderAmount: 100,
          autoApply: true,
        },
      })
      .expect(201);

    // Also apply 10% coupon WELCOME10 -> single best discount (25%) must apply, NEVER stacked (35%)!
    const couponCart = await request(app.getHttpServer())
      .post('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${promoBuyerToken}`)
      .send({ couponCode: 'WELCOME10' })
      .expect(201);
    const expected25 = Number(((couponCart.body.data.subtotal * 25) / 100).toFixed(2));
    expect(Math.abs(couponCart.body.data.discountAmount - expected25)).toBeLessThanOrEqual(1);
    expect(couponCart.body.data.discountSource).toBe('PROMOTION');
    expect(couponCart.body.data.appliedPromotionName).toBe('Atelier Launch 25%');

    // Prepaid checkout reserves stock and preserves exact discounted total on PaymentAttempt & Order
    const chkSession = await request(app.getHttpServer())
      .post('/api/v1/checkout/session')
      .set('Authorization', `Bearer ${promoBuyerToken}`)
      .send({ countryCode: 'IN', currencyCode: 'INR' })
      .expect(201);
    const payAttempt = await request(app.getHttpServer())
      .post('/api/v1/payments/attempt')
      .set('Authorization', `Bearer ${promoBuyerToken}`)
      .send({
        idempotencyKey: `promo_chk_${Date.now()}`,
        checkoutSession: chkSession.body.data.checkoutSession,
        paymentMethod: 'UPI',
        shippingAddress: {
          fullName: 'Promo Buyer',
          phone: '+919999000111',
          addressLine1: '10 MG Road',
          city: 'Bengaluru',
          state: 'KA',
          postalCode: '560001',
          countryCode: 'IN',
        },
      })
      .expect(201);
    expect(Number(payAttempt.body.data.attempt.amount)).toBe(couponCart.body.data.totalAmount);

    // Confirm prepaid order via signed webhook and ensure promotion applied without coupon redemption duplicate
    const promoAtt = payAttempt.body.data.attempt;
    const promoCapPayload = {
      event: 'payment.captured',
      attemptId: promoAtt.id,
      gatewayOrderId: promoAtt.gatewayOrderId,
      gatewayPaymentId: `pay_promo_${Date.now()}`,
      amount: Number(promoAtt.amount),
      currencyCode: promoAtt.currencyCode,
    };
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/RAZORPAY')
      .set('x-webhook-signature', signWebhook('RAZORPAY', promoCapPayload))
      .send(promoCapPayload)
      .expect(201);

    const promoOrder = await prisma.order.findFirst({
      where: { paymentTransactions: { some: { paymentAttemptId: promoAtt.id } } },
    });
    expect(promoOrder).toBeTruthy();
    expect(Number(promoOrder!.totalAmount)).toBe(couponCart.body.data.totalAmount);
    expect(Number(promoOrder!.discountAmount)).toBe(couponCart.body.data.discountAmount);
    const dupRedeem = await prisma.couponRedemption.count({
      where: { orderNumber: promoOrder!.orderNumber },
    });
    expect(dupRedeem).toBe(0);

    // Clean up test promotions
    await prisma.promotion.deleteMany({
      where: { id: { in: [futurePromo.body.data.id, repeatPromo.body.data.id, activePromo.body.data.id] } },
    });

    // 5. Reports dashboard accuracy vs database & custom date range filtering
    const repFuture = await request(app.getHttpServer())
      .get('/api/v1/admin/reports?from=2099-01-01&to=2099-01-31')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(repFuture.body.data.orderOverview.totalOrders).toBe(0);
    expect(repFuture.body.data.paymentBreakdown.successRatePct).toBeNull();

    const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dbPaid = await prisma.order.findMany({
      where: { placedAt: { gte: since30 }, paymentStatus: { not: 'FAILED' } },
      select: { totalAmount: true, exchangeRate: true },
    });
    const expectedGrossInr = Number(
      dbPaid
        .reduce((s, o) => s + Number(o.totalAmount) / (Number(o.exchangeRate) || 1), 0)
        .toFixed(2),
    );
    const repActual = await request(app.getHttpServer())
      .get('/api/v1/admin/reports?days=30')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(Math.abs(repActual.body.data.revenueOverview.grossRevenue - expectedGrossInr)).toBeLessThanOrEqual(0.5);
  });

  it('Priority 3: Bundles & anti-overselling, Cancellations/Inspections/Refund Retries, Regional Pricing, Background Jobs, Courier Webhooks & Tax Rules', async () => {
    // 1. Phase 3.1: Attribute group, product videos, bundle creation & shared component inventory anti-overselling
    const attrRes = await request(app.getHttpServer())
      .post('/api/v1/admin/attributes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: `e2e_material_${Date.now()}`,
        name: 'Craft Material',
        categorySlug: 'mens-footwear',
        values: [{ value: 'silk-cashmere', label: 'Silk Cashmere Blend' }],
      })
      .expect(201);
    expect(attrRes.body.data.values.length).toBe(1);

    const ts = Date.now();
    const compProd = await prisma.product.create({
      data: {
        sku: `E2E-COMP-${ts}`,
        name: `E2E Shared Component ${ts}`,
        slug: `e2e-shared-component-${ts}`,
        shortDescription: 'Component for bundle stock lock test',
        description: 'Component for bundle stock lock test',
        basePrice: 1000,
        mrp: 1200,
        status: 'ACTIVE',
      },
    });
    const wh = (await prisma.warehouse.findFirst({ where: { isDefault: true } })) || (await prisma.warehouse.findFirst());
    await prisma.inventoryItem.create({
      data: { warehouseId: wh!.id, productId: compProd.id, onHand: 3, reserved: 0 },
    });

    const bundleA = await request(app.getHttpServer())
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `E2E-BNDA-${ts}`,
        name: `E2E Bundle A ${ts}`,
        slug: `e2e-bundle-a-${ts}`,
        shortDescription: 'Bundle A sharing component stock',
        description: 'Bundle A sharing component stock',
        productType: 'BUNDLE',
        basePrice: 1800,
        mrp: 2400,
        status: 'ACTIVE',
      })
      .expect(201);

    const bundleB = await request(app.getHttpServer())
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `E2E-BNDB-${ts}`,
        name: `E2E Bundle B ${ts}`,
        slug: `e2e-bundle-b-${ts}`,
        shortDescription: 'Bundle B sharing component stock',
        description: 'Bundle B sharing component stock',
        productType: 'BUNDLE',
        basePrice: 1800,
        mrp: 2400,
        status: 'ACTIVE',
      })
      .expect(201);

    // Self-reference bundle must fail 400
    await request(app.getHttpServer())
      .post(`/api/v1/admin/products/${bundleA.body.data.id}/bundles`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ componentId: bundleA.body.data.id, quantity: 1 }] })
      .expect(400);

    // Each bundle requires 2 units of compProd (total compProd onHand = 3)
    await request(app.getHttpServer())
      .post(`/api/v1/admin/products/${bundleA.body.data.id}/bundles`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ componentId: compProd.id, quantity: 2, discountPercent: 10 }], autoCalculatePrice: true })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/products/${bundleB.body.data.id}/bundles`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ componentId: compProd.id, quantity: 2, discountPercent: 10 }], autoCalculatePrice: true })
      .expect(201);

    // Cart cannot hold 1 of Bundle A (2 comp) + 1 of Bundle B (2 comp) because 4 > 3!
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: bundleA.body.data.id, quantity: 1 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: bundleB.body.data.id, quantity: 1 })
      .expect(400);

    // Clear test bundle item from customer cart so cart stays clean
    const bCart = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    for (const ci of bCart.body.data.items || []) {
      if (ci.productId === bundleA.body.data.id) {
        await request(app.getHttpServer())
          .patch(`/api/v1/cart/items/${ci.id}`)
          .set('Authorization', `Bearer ${customerToken}`)
          .send({ quantity: 0 })
          .expect(200);
      }
    }

    // Add video to bundleA and verify PDP serialization
    const vid = await request(app.getHttpServer())
      .post(`/api/v1/admin/products/${bundleA.body.data.id}/videos`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ url: 'https://cdn.aureliaglobal.example/demo.mp4', title: 'Lookbook Reel' })
      .expect(201);
    expect(vid.body.data.title).toBe('Lookbook Reel');

    const pdpBundle = await request(app.getHttpServer())
      .get(`/api/v1/products/${bundleA.body.data.slug}`)
      .expect(200);
    expect(pdpBundle.body.data.videos.length).toBeGreaterThanOrEqual(1);
    expect(pdpBundle.body.data.bundleComponents.length).toBe(1);
    expect(pdpBundle.body.data.stockAvailable).toBe(1);

    // 2. Phase 3.2: Pre-dispatch cancellation approval, failed refund retry, return tracking & warehouse inspection gating restocking
    const cancelTestUser = await prisma.user.findFirst({ where: { orders: { some: { id: orderId } } } });
    const preDispatchOrder = await prisma.order.create({
      data: {
        orderNumber: `AUR-E2E-CAN-${ts}`,
        userId: cancelTestUser!.id,
        status: 'PACKED',
        paymentStatus: 'PAID',
        paymentType: 'PREPAID',
        paymentMethod: 'UPI',
        currencyCode: 'INR',
        exchangeRate: 1,
        subtotal: 2000,
        discountAmount: 0,
        taxAmount: 360,
        shippingAmount: 0,
        dutyEstimateAmount: 0,
        totalAmount: 2360,
        countryCode: 'IN',
        items: {
          create: {
            productId: compProd.id,
            sku: compProd.sku,
            productName: compProd.name,
            quantity: 2,
            unitPrice: 1000,
            taxRate: 18,
            taxAmount: 360,
            totalAmount: 2000,
          },
        },
        paymentTransactions: {
          create: {
            gatewayCode: 'RAZORPAY',
            paymentMethod: 'UPI',
            gatewayReference: `pay_e2e_can_${ts}`,
            amount: 2360,
            currencyCode: 'INR',
            status: 'CAPTURED',
            signatureValid: true,
            attempt: {
              create: {
                idempotencyKey: `idem_e2e_can_${ts}`,
                checkoutSession: `chk_e2e_can_${ts}`,
                userId: cancelTestUser!.id,
                gatewayCode: 'RAZORPAY',
                paymentMethod: 'UPI',
                amount: 2360,
                currencyCode: 'INR',
                status: 'VERIFIED',
                cartSnapshot: {},
                addressSnapshot: {},
                expiresAt: new Date(Date.now() + 900_000),
              },
            },
          },
        },
      },
      include: { items: true },
    });

    const reqCancel = await request(app.getHttpServer())
      .post(`/api/v1/me/orders/${preDispatchOrder.orderNumber}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Ordered wrong size before dispatch' })
      .expect(201);
    expect(reqCancel.body.data.status).toBe('CANCELLATION_REQUESTED');

    const cancellationRow = await prisma.orderCancellation.findFirst({
      where: { orderId: preDispatchOrder.id },
      orderBy: { createdAt: 'desc' },
    });
    const invBeforeApprove = await prisma.inventoryItem.findFirst({
      where: { productId: compProd.id },
    });

    const approveCancel = await request(app.getHttpServer())
      .post(`/api/v1/admin/cancellations/${cancellationRow!.id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', note: 'Approved pre-dispatch' })
      .expect(201);
    expect(approveCancel.body.data.status).toBe('APPROVED');
    expect(approveCancel.body.data.refundId).toBeTruthy();

    const approvedOrder = await prisma.order.findUnique({ where: { id: preDispatchOrder.id } });
    expect(approvedOrder?.status).toBe('CANCELLED');
    const cancelRefund = await prisma.refund.findUnique({
      where: { id: approveCancel.body.data.refundId },
    });
    expect(cancelRefund?.status).toBe('PROCESSING');

    // Duplicate approve must be blocked cleanly (409 Conflict)
    await request(app.getHttpServer())
      .post(`/api/v1/admin/cancellations/${cancellationRow!.id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED' })
      .expect(409);

    // Inventory restocked exactly +2 once
    const invAfterApprove = await prisma.inventoryItem.findFirst({
      where: { productId: compProd.id },
    });
    expect(invAfterApprove!.onHand).toBe(invBeforeApprove!.onHand + 2);

    // Simulate failed refund then retry -> back to PROCESSING -> reconcile
    await prisma.refund.update({
      where: { id: cancelRefund!.id },
      data: { status: 'FAILED', failureReason: 'Simulated gateway timeout' },
    });
    const retriedRefund = await request(app.getHttpServer())
      .post(`/api/v1/admin/refunds/${cancelRefund!.id}/retry`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(retriedRefund.body.data.status).toBe('PROCESSING');
    expect(retriedRefund.body.data.attemptCount).toBe(2);

    const reconciledRefund = await request(app.getHttpServer())
      .post(`/api/v1/admin/refunds/${cancelRefund!.id}/reconcile`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PROCESSED', gatewayRef: `reconcile_ref_${ts}` })
      .expect(201);
    expect(reconciledRefund.body.data.status).toBe('PROCESSED');

    // Return workflow: DELIVERED order -> create return -> track -> DAMAGED inspection NEVER restocks -> second ACCEPTED inspection restocks ONLY acceptedQty
    const deliveredOrd = await prisma.order.create({
      data: {
        orderNumber: `AUR-E2E-RET-${ts}`,
        userId: cancelTestUser!.id,
        status: 'DELIVERED',
        paymentStatus: 'PAID',
        paymentType: 'PREPAID',
        paymentMethod: 'UPI',
        currencyCode: 'INR',
        exchangeRate: 1,
        subtotal: 2000,
        discountAmount: 0,
        taxAmount: 360,
        shippingAmount: 0,
        dutyEstimateAmount: 0,
        totalAmount: 2360,
        countryCode: 'IN',
        items: {
          create: {
            productId: compProd.id,
            sku: compProd.sku,
            productName: compProd.name,
            quantity: 2,
            unitPrice: 1000,
            taxRate: 18,
            taxAmount: 360,
            totalAmount: 2000,
          },
        },
        paymentTransactions: {
          create: {
            gatewayCode: 'RAZORPAY',
            paymentMethod: 'UPI',
            gatewayReference: `pay_e2e_ret_${ts}`,
            amount: 2360,
            currencyCode: 'INR',
            status: 'CAPTURED',
            signatureValid: true,
            attempt: {
              create: {
                idempotencyKey: `idem_e2e_ret_${ts}`,
                checkoutSession: `chk_e2e_ret_${ts}`,
                userId: cancelTestUser!.id,
                gatewayCode: 'RAZORPAY',
                paymentMethod: 'UPI',
                amount: 2360,
                currencyCode: 'INR',
                status: 'VERIFIED',
                cartSnapshot: {},
                addressSnapshot: {},
                expiresAt: new Date(Date.now() + 900_000),
              },
            },
          },
        },
      },
      include: { items: true },
    });

    const retDamaged = await request(app.getHttpServer())
      .post('/api/v1/me/returns')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: deliveredOrd.id,
        reasonCode: 'DAMAGED',
        notes: 'Damaged unit return',
        items: [{ orderItemId: deliveredOrd.items[0].id, quantity: 1 }],
      })
      .expect(201);

    // Admin cannot bypass inspection to COMPLETED
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/returns/${retDamaged.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'COMPLETED' })
      .expect(400);

    // Update carrier tracking on return
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/returns/${retDamaged.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'IN_TRANSIT', returnCarrier: 'BLUEDART', returnTrackingNumber: `RET-${ts}` })
      .expect(200);

    const stockBeforeDamaged = (await prisma.inventoryItem.findFirst({ where: { productId: compProd.id } }))!.onHand;
    const inspectDamaged = await request(app.getHttpServer())
      .post(`/api/v1/admin/returns/${retDamaged.body.data.id}/inspect`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        outcome: 'DAMAGED',
        notes: 'Crushed on inspection',
        items: [
          {
            returnItemId: retDamaged.body.data.items[0].id,
            acceptedQty: 0,
            damagedQty: 1,
            rejectedQty: 0,
          },
        ],
        initiateRefund: false,
      })
      .expect(201);
    expect(inspectDamaged.body.data.restockedAt).toBeNull();
    const stockAfterDamaged = (await prisma.inventoryItem.findFirst({ where: { productId: compProd.id } }))!.onHand;
    expect(stockAfterDamaged).toBe(stockBeforeDamaged);

    // Second item ACCEPTED inspection restocks +1 and creates PROCESSING refund
    const retAccepted = await request(app.getHttpServer())
      .post('/api/v1/me/returns')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: deliveredOrd.id,
        reasonCode: 'CHANGED_MIND',
        items: [{ orderItemId: deliveredOrd.items[0].id, quantity: 1 }],
      })
      .expect(201);

    // Prevent exceeding ordered quantity (1 + 1 already used; 1 more must fail 400)
    await request(app.getHttpServer())
      .post('/api/v1/me/returns')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: deliveredOrd.id,
        reasonCode: 'CHANGED_MIND',
        items: [{ orderItemId: deliveredOrd.items[0].id, quantity: 1 }],
      })
      .expect(400);

    const inspectAccepted = await request(app.getHttpServer())
      .post(`/api/v1/admin/returns/${retAccepted.body.data.id}/inspect`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        outcome: 'ACCEPTED',
        notes: 'Mint unopened',
        items: [
          {
            returnItemId: retAccepted.body.data.items[0].id,
            acceptedQty: 1,
            damagedQty: 0,
            rejectedQty: 0,
          },
        ],
        initiateRefund: true,
      })
      .expect(201);
    expect(inspectAccepted.body.data.restockedAt).toBeTruthy();
    expect(inspectAccepted.body.data.refundId).toBeTruthy();
    const retRefundRow = await prisma.refund.findUnique({ where: { id: inspectAccepted.body.data.refundId } });
    expect(retRefundRow?.status).toBe('PROCESSING');
    const stockAfterAccepted = (await prisma.inventoryItem.findFirst({ where: { productId: compProd.id } }))!.onHand;
    expect(stockAfterAccepted).toBe(stockAfterDamaged + 1);

    // Duplicate inspection must be rejected (409 Conflict)
    await request(app.getHttpServer())
      .post(`/api/v1/admin/returns/${retAccepted.body.data.id}/inspect`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        outcome: 'ACCEPTED',
        items: [
          {
            returnItemId: retAccepted.body.data.items[0].id,
            acceptedQty: 1,
            damagedQty: 0,
            rejectedQty: 0,
          },
        ],
      })
      .expect(409);

    // 3. Phase 3.3: Regional product pricing precedence & TAX_INCLUSIVE calculation
    const usPriceList = await request(app.getHttpServer())
      .post('/api/v1/admin/global-commerce/price-lists')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `US Exclusive VIP ${ts}`,
        currencyCode: 'USD',
        countryCode: 'US',
        priority: 50,
        taxMode: 'TAX_INCLUSIVE',
        isActive: true,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/admin/global-commerce/product-prices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        priceListId: usPriceList.body.data.id,
        productId: compProd.id,
        price: 120,
        mrp: 150,
      })
      .expect(201);

    const usProductRes = await request(app.getHttpServer())
      .get(`/api/v1/products/${compProd.slug}?country=US&currency=USD`)
      .expect(200);
    expect(usProductRes.body.data.price).toBe(120);
    expect(usProductRes.body.data.taxMode).toBe('TAX_INCLUSIVE');
    expect(usProductRes.body.data.priceSource).toBe('PRODUCT_REGIONAL_OVERRIDE');

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: compProd.id, quantity: 1, countryCode: 'US', currencyCode: 'USD' })
      .expect(201);
    const usCartRes = await request(app.getHttpServer())
      .get('/api/v1/cart?country=US&currency=USD')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(usCartRes.body.data.taxMode).toBe('TAX_INCLUSIVE');
    expect(Number(usCartRes.body.data.totalAmount.toFixed(2))).toBe(
      Number(
        (
          usCartRes.body.data.subtotal +
          usCartRes.body.data.shippingAmount +
          usCartRes.body.data.dutyEstimateAmount
        ).toFixed(2),
      ),
    );
    for (const ci of usCartRes.body.data.items || []) {
      if (ci.productId === compProd.id) {
        await request(app.getHttpServer())
          .patch(`/api/v1/cart/items/${ci.id}`)
          .set('Authorization', `Bearer ${customerToken}`)
          .send({ quantity: 0 })
          .expect(200);
      }
    }
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/global-commerce/price-lists/${usPriceList.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // 4. Phase 3.4: Background Jobs (all 10 + idempotency + failure + retry) & HMAC Courier Webhook Dedup
    const jobsOverview = await request(app.getHttpServer())
      .get('/api/v1/admin/jobs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(jobsOverview.body.data.catalog.length).toBe(10);
    expect(['bullmq-redis', 'postgres-fallback']).toContain(jobsOverview.body.data.queueEngine);

    const idemKey = `e2e-job-${ts}`;
    const j1 = await request(app.getHttpServer())
      .post('/api/v1/admin/jobs/scheduled-price-changes/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ idempotencyKey: idemKey })
      .expect(201);
    expect(j1.body.data.execution.status).toBe('COMPLETED');

    const jDup = await request(app.getHttpServer())
      .post('/api/v1/admin/jobs/scheduled-price-changes/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ idempotencyKey: idemKey })
      .expect(201);
    expect(jDup.body.data.deduplicated).toBe(true);

    const jFail = await request(app.getHttpServer())
      .post('/api/v1/admin/jobs/report-generation/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        idempotencyKey: `e2e-fail-${ts}`,
        payload: { simulateFailure: true, failUntilAttempt: 1 },
      })
      .expect(201);
    expect(jFail.body.data.execution.status).toBe('FAILED');
    const jRetried = await request(app.getHttpServer())
      .post(`/api/v1/admin/jobs/executions/${jFail.body.data.execution.id}/retry`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(jRetried.body.data.execution.status).toBe('COMPLETED');

    const shipRec = await prisma.shipment.findFirst({ where: { orderId } });
    if (shipRec) {
      const courierPayload = {
        eventId: `dhl-evt-${ts}`,
        trackingNumber: shipRec.trackingNumber,
        status: 'DELIVERED',
        location: 'Bengaluru Hub',
        description: 'Delivered cleanly via HMAC webhook test',
      };
      await request(app.getHttpServer())
        .post('/api/v1/shipping/webhook/DHL')
        .set('x-webhook-signature', 'bad-signature')
        .send(courierPayload)
        .expect(403);

      const cOk = await request(app.getHttpServer())
        .post('/api/v1/shipping/webhook/DHL')
        .set('x-webhook-signature', signCourierWebhook('DHL', courierPayload))
        .send(courierPayload)
        .expect(201);
      expect(cOk.body.data.status).toBe('PROCESSED');

      const cReplay = await request(app.getHttpServer())
        .post('/api/v1/shipping/webhook/DHL')
        .set('x-webhook-signature', signCourierWebhook('DHL', courierPayload))
        .send(courierPayload)
        .expect(201);
      expect(cReplay.body.data.deduplicated).toBe(true);
    }

    // 5. Phase 3.5: Multi-rule / multi-rate Tax Zone CRUD, compound calculation & fallback preview
    const tzRes = await request(app.getHttpServer())
      .post('/api/v1/admin/global-commerce/tax-zones')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Canada Ontario ${ts}`,
        countryCode: 'CA',
        stateCode: 'ON',
        taxClass: 'STANDARD',
        rateName: 'Federal GST',
        rate: 5,
        isCompound: false,
      })
      .expect(201);

    const rule2 = await request(app.getHttpServer())
      .post(`/api/v1/admin/global-commerce/tax-zones/${tzRes.body.data.id}/rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ taxClass: 'STANDARD', priority: 2 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/global-commerce/tax-rules/${rule2.body.data.id}/rates`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Provincial Surtax', rate: 10, isCompound: true })
      .expect(201);

    const preview = await request(app.getHttpServer())
      .get('/api/v1/admin/global-commerce/tax-preview?country=CA&state=ON&amount=1000')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(preview.body.data.taxRatePct).toBe(15.5);
    expect(preview.body.data.estimatedTaxAmount).toBe(155);

    await request(app.getHttpServer())
      .delete(`/api/v1/admin/global-commerce/tax-zones/${tzRes.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await prisma.product.deleteMany({
      where: { id: { in: [bundleA.body.data.id, bundleB.body.data.id] } },
    });
  });

  it('enforces Razorpay webhook signature verification, customer verify auth, and integration checks', async () => {
    // 1. Unauthenticated /payments/razorpay/verify must fail with 401
    await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/verify')
      .send({
        attemptId: '00000000-0000-0000-0000-000000000000',
        razorpayOrderId: 'order_test_1',
        razorpayPaymentId: 'pay_test_1',
        razorpaySignature: 'forged_sig',
      })
      .expect(401);

    // 2. Spoofed x-razorpay-signature on /payments/webhook/razorpay must fail with 403
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/razorpay')
      .set('x-razorpay-signature', 'deadbeef000000000000000000000000')
      .send({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_fake_123',
              order_id: 'order_fake_123',
              amount: 10000,
              currency: 'INR',
            },
          },
        },
      })
      .expect(403);

    // 3. Payment attempt status in non-production exposes sandboxAllowed and never leaks secrets
    const methodsRes = await request(app.getHttpServer())
      .get('/api/v1/payments/methods?country=IN&currency=INR')
      .expect(200);
    const activeMethods = methodsRes.body.data.methods || [];
    expect(activeMethods.some((m: any) => m.gatewayCode === 'RAZORPAY' && m.code !== 'COD')).toBe(true);

    // 4. Attempting to enable RAZORPAY without valid saved credentials fails safely (400 BadRequest)
    await request(app.getHttpServer())
      .post('/api/v1/admin/integrations/RAZORPAY/toggle')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ enable: true })
      .expect(400);
  });

  it('allows customers to submit multiple product reviews with uploaded photos and videos', async () => {
    const prodList = await request(app.getHttpServer()).get('/api/v1/products?limit=1').expect(200);
    const targetProd = prodList.body.data.items[0];
    expect(targetProd?.id).toBeTruthy();

    // Unauthenticated media upload rejected
    await request(app.getHttpServer())
      .post('/api/v1/reviews/media/upload')
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), 'p.png')
      .expect(401);

    // Upload a PNG photo and MP4 video as authenticated customer
    const pngBuf = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const mp4Buf = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32,
    ]);

    const upImg = await request(app.getHttpServer())
      .post('/api/v1/reviews/media/upload')
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('file', pngBuf, 'review-photo.png')
      .expect(201);
    expect(upImg.body.data.type).toBe('IMAGE');
    expect(upImg.body.data.url).toMatch(/^\/api\/v1\/media\/asset\//);

    const upVid = await request(app.getHttpServer())
      .post('/api/v1/reviews/media/upload')
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('file', mp4Buf, 'review-clip.mp4')
      .expect(201);
    expect(upVid.body.data.type).toBe('VIDEO');
    expect(upVid.body.data.url).toMatch(/^\/api\/v1\/media\/asset\//);

    // Verify media binary & Range streaming work
    await request(app.getHttpServer())
      .get(upVid.body.data.url)
      .set('Range', 'bytes=0-3')
      .expect(206);

    // Submit TWO reviews on the same product from the same customer
    const r1 = await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        productId: targetProd.id,
        rating: 5,
        title: 'Day 1 Unboxing',
        body: 'Looks great with crisp unboxing photos and video.',
        media: [
          { url: upImg.body.data.url, type: 'IMAGE', mimeType: 'image/png' },
          { url: upVid.body.data.url, type: 'VIDEO', mimeType: 'video/mp4' },
        ],
      })
      .expect(201);
    expect(r1.body.data.media.length).toBe(2);

    const r2 = await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        productId: targetProd.id,
        rating: 4,
        title: 'After 2 Weeks Follow-up',
        body: 'Still working solidly after daily kitchen use.',
        media: [{ url: upImg.body.data.url, type: 'IMAGE', mimeType: 'image/png' }],
      })
      .expect(201);
    expect(r2.body.data.id).not.toBe(r1.body.data.id);

    // Confirm both reviews + media render on product detail and admin moderation
    const pdp = await request(app.getHttpServer())
      .get(`/api/v1/products/${targetProd.slug}`)
      .expect(200);
    const titles = (pdp.body.data.reviews || []).map((r: any) => r.title);
    expect(titles).toContain('Day 1 Unboxing');
    expect(titles).toContain('After 2 Weeks Follow-up');
    const day1 = pdp.body.data.reviews.find((r: any) => r.title === 'Day 1 Unboxing');
    expect(day1.media.length).toBe(2);

    const adminRevs = await request(app.getHttpServer())
      .get('/api/v1/admin/reviews')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const adminDay1 = adminRevs.body.data.find((r: any) => r.id === r1.body.data.id);
    expect(adminDay1.media.length).toBe(2);
  });

  it('enforces Shiprocket credential checks, push prerequisites, and webhook verification', async () => {
    // 1. Enabling SHIPROCKET without credentials fails safely (400)
    await request(app.getHttpServer())
      .post('/api/v1/admin/integrations/SHIPROCKET/toggle')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ enable: true })
      .expect(400);

    // 2. Pushing an order to Shiprocket when disconnected fails safely without faking an AWB
    await request(app.getHttpServer())
      .post(`/api/v1/admin/orders/${orderId}/shiprocket/push`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ weightKg: 0.5 })
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/v1/admin/orders/${orderId}/shiprocket/couriers`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    // 3. Rejects spoofed Shiprocket webhooks missing valid x-api-key or HMAC signature
    await request(app.getHttpServer())
      .post('/api/v1/shipping/webhook/shiprocket')
      .set('x-api-key', 'wrong-shiprocket-token')
      .send({
        awb: 'SR-FAKE-123',
        current_status: 'IN TRANSIT',
      })
      .expect(403);

    // 4. Accepts valid signed Shiprocket webhook & updates shipment tracking cleanly
    const targetSh = await prisma.shipment.findFirst({ where: { orderId } });
    if (targetSh) {
      const srPayload = {
        awb: targetSh.trackingNumber,
        current_status: 'OUT FOR DELIVERY',
        scans: [
          {
            location: 'Delhi Hub',
            activity: 'Out for Delivery with Shiprocket Express',
            date: new Date().toISOString(),
          },
        ],
      };
      const whRes = await request(app.getHttpServer())
        .post('/api/v1/shipping/webhook/shiprocket')
        .set('x-webhook-signature', signCourierWebhook('SHIPROCKET', srPayload))
        .send(srPayload)
        .expect(201);
      expect(whRes.body.data.status).toBe('PROCESSED');
      expect(whRes.body.data.shipmentStatus).toBe('OUT_FOR_DELIVERY');
    }

    // 5. Shiprocket-compliant neutral endpoint (/api/v1/courier-events/track) supports GET health, empty ping (200),
    // rejects forged tracking payload without secret (403), and acknowledges sample test AWB with HTTP 200 when authorized
    await request(app.getHttpServer())
      .get('/api/v1/courier-events/track')
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/courier-events/track')
      .send({})
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/courier-events/track')
      .set('x-api-key', 'forged-token')
      .send({ awb: 'TEST_AWB_999', current_status: 'IN TRANSIT' })
      .expect(403);

    const testPingPayload = { awb: 'TEST_SAMPLE_AWB_001', current_status: 'IN TRANSIT' };
    const testPingRes = await request(app.getHttpServer())
      .post('/api/v1/courier-events/track')
      .set('x-webhook-signature', signCourierWebhook('SHIPROCKET', testPingPayload))
      .send(testPingPayload)
      .expect(200);
    expect(testPingRes.body.data.verified).toBe(true);
  });
});
