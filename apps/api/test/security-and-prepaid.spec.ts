import { describe, expect, it } from 'vitest';
import {
  assertPrepaidOnlyMethod,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  SectionConfigSchema,
} from '@gcp/shared';
import { CryptoService } from '../src/common/crypto.service';
import { validateUploadedReviewMedia } from '../src/common/media-upload';
import { ShiprocketService } from '../src/common/shiprocket.service';
import {
  getAdminJwtSecret,
  getCustomerJwtSecret,
  validateProductionSecrets,
} from '../src/common/security-config';

describe('Security, Prepaid-Only Rules & RBAC Unit Tests', () => {
  const crypto = new CryptoService();

  it('strictly rejects COD, Pay Later, and offline payment methods', () => {
    for (const forbidden of [
      'COD',
      'cash_on_delivery',
      'PAY_ON_DELIVERY',
      'PAY_LATER',
      'POSTPAID',
      'OFFLINE_CASH',
      'UNKNOWN_METHOD',
    ]) {
      expect(() => assertPrepaidOnlyMethod(forbidden)).toThrow();
    }
  });

  it('allows approved prepaid payment methods', () => {
    for (const ok of ['UPI', 'card', 'NET_BANKING', 'WALLET', 'PAYPAL', 'APPLE_PAY', 'GOOGLE_PAY']) {
      expect(assertPrepaidOnlyMethod(ok)).toBe(ok.toUpperCase());
    }
  });

  it('hashes and verifies passwords with Argon2id', async () => {
    const hashed = await crypto.hashPassword('EnterprisePass@2026');
    expect(hashed.startsWith('$argon2id$')).toBe(true);
    expect(await crypto.verifyPassword(hashed, 'EnterprisePass@2026')).toBe(true);
    expect(await crypto.verifyPassword(hashed, 'WrongPass')).toBe(false);
  });

  it('encrypts and decrypts integration secrets with AES-256-GCM', () => {
    const secret = 'rzp_live_super_secret_987654';
    const enc = crypto.encryptSecret(secret);
    expect(enc).not.toContain(secret);
    expect(crypto.decryptSecret(enc)).toBe(secret);
    expect(crypto.maskSecret(secret)).toBe('rzp***654');
  });

  it('verifies HMAC-SHA256 webhook signatures and rejects spoofed payloads', () => {
    const payload = 'RAZORPAY:gw_ord_123:PAID';
    const key = 'webhook-secret-xyz';
    const sig = crypto.computeHmacSha256(payload, key);
    expect(crypto.verifyHmacSha256(payload, sig, key)).toBe(true);
    expect(crypto.verifyHmacSha256(payload, '0'.repeat(sig.length), key)).toBe(false);
    expect(crypto.verifyHmacSha256(`${payload}_tampered`, sig, key)).toBe(false);
  });

  it('enforces safe schema-driven CMS section types', () => {
    expect(() =>
      SectionConfigSchema.parse({
        id: '1',
        type: 'arbitrary_js_eval',
        title: 'Bad',
      }),
    ).toThrow();

    const valid = SectionConfigSchema.parse({
      id: 'hero-1',
      type: 'hero_slider',
      title: 'Welcome',
    });
    expect(valid.type).toBe('hero_slider');
  });

  it('enforces least-privilege RBAC permissions per enterprise role', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.SUPER_ADMIN).toContain(PERMISSIONS.BACKUPS_MANAGE);
    expect(DEFAULT_ROLE_PERMISSIONS.ANALYST).not.toContain(PERMISSIONS.PRODUCTS_DELETE);
    expect(DEFAULT_ROLE_PERMISSIONS.ANALYST).not.toContain(PERMISSIONS.ORDERS_REFUND);
    expect(DEFAULT_ROLE_PERMISSIONS.FINANCE_MANAGER).toContain(PERMISSIONS.REFUNDS_APPROVE);
  });

  it('rejects missing, empty, weak, or known default secrets in production without leaking secret values', () => {
    const validProdEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'prod_jwt_access_9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f',
      JWT_REFRESH_SECRET: 'prod_jwt_refresh_1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d',
      ADMIN_JWT_SECRET: 'prod_admin_jwt_4f5e6d7c8b9a0f1e2d3c4b5a69788796',
      CSRF_SECRET: 'prod_csrf_token_secret_6f7e8d9c0b1a2f3e4d5c6b7a8998a7b6',
      SHIPPING_LABEL_SECRET: 'prod_ship_lbl_secret_9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d',
      ENCRYPTION_KEY: 'a3f4c891e7b204d95c6e18f02a4b7d93e6c182f40b5d9a7c3e1f68a24c9d0b1e',
      PAYMENT_WEBHOOK_SECRET: 'prod_webhook_hmac_secret_89a1b2c3d4e5f6',
    };

    expect(() => validateProductionSecrets(validProdEnv)).not.toThrow();
    expect(getCustomerJwtSecret(validProdEnv)).toBe(validProdEnv.JWT_ACCESS_SECRET);
    expect(getAdminJwtSecret(validProdEnv)).toBe(validProdEnv.ADMIN_JWT_SECRET);

    // Missing SHIPPING_LABEL_SECRET fails startup (no JWT_ACCESS_SECRET fallback)
    const missingLabel = { ...validProdEnv };
    delete missingLabel.SHIPPING_LABEL_SECRET;
    expect(() => validateProductionSecrets(missingLabel)).toThrow(/SHIPPING_LABEL_SECRET/);

    // Reusing the same secret across distinct security domains fails startup
    expect(() =>
      validateProductionSecrets({
        ...validProdEnv,
        SHIPPING_LABEL_SECRET: validProdEnv.JWT_ACCESS_SECRET,
      }),
    ).toThrow(/must not reuse/);

    // Missing required secret fails startup
    const missingJwt = { ...validProdEnv };
    delete missingJwt.JWT_ACCESS_SECRET;
    expect(() => validateProductionSecrets(missingJwt)).toThrow(/JWT_ACCESS_SECRET/);

    // Empty secret fails startup
    expect(() =>
      validateProductionSecrets({ ...validProdEnv, ADMIN_JWT_SECRET: '   ' }),
    ).toThrow(/ADMIN_JWT_SECRET/);

    // Known dev default fails startup and never logs secret string
    const knownDefault = 'dev-access-secret-change-in-production-32chars';
    try {
      validateProductionSecrets({ ...validProdEnv, JWT_ACCESS_SECRET: knownDefault });
      throw new Error('Expected validation failure');
    } catch (err: any) {
      expect(err.message).toContain('JWT_ACCESS_SECRET');
      expect(err.message).not.toContain(knownDefault);
    }

    // Weak / non-64-hex AES key fails startup and never logs key material
    const badAes = 'not-a-valid-64-hex-encryption-key-secret-value';
    try {
      validateProductionSecrets({ ...validProdEnv, ENCRYPTION_KEY: badAes });
      throw new Error('Expected validation failure');
    } catch (err: any) {
      expect(err.message).toContain('ENCRYPTION_KEY');
      expect(err.message).not.toContain(badAes);
    }

    // Missing webhook secret fails startup
    const noWebhook = { ...validProdEnv };
    delete noWebhook.PAYMENT_WEBHOOK_SECRET;
    expect(() => validateProductionSecrets(noWebhook)).toThrow(/webhook secret/i);

    // Development configuration remains usable outside production
    expect(() =>
      validateProductionSecrets({ NODE_ENV: 'development' }),
    ).not.toThrow();
  });

  it('validates HMAC-signed CSRF pairs and expiring shipping label tokens', () => {
    const csrf1 = crypto.issueCsrfToken();
    const csrf2 = crypto.issueCsrfToken();
    const expiredCsrf = crypto.issueCsrfToken(-30);
    expect(crypto.verifyCsrfPair(csrf1, csrf1)).toBe(true);
    expect(crypto.verifyCsrfPair(csrf1, csrf2)).toBe(false);
    expect(crypto.verifyCsrfPair(expiredCsrf, expiredCsrf)).toBe(false);
    expect(crypto.verifyCsrfPair(csrf1, `${csrf1}x`)).toBe(false);
    expect(crypto.verifyCsrfPair('', csrf1)).toBe(false);

    const lblToken = crypto.signShippingLabelToken('AUR-100', 'AWB-999', 300);
    expect(crypto.verifyShippingLabelToken(lblToken, 'AUR-100', 'AWB-999')).toBe(true);
    expect(crypto.verifyShippingLabelToken(lblToken, 'AUR-OTHER', 'AWB-999')).toBe(false);
    expect(crypto.verifyShippingLabelToken(lblToken, 'AUR-100', 'AWB-OTHER')).toBe(false);
    // Max TTL bounded to 900s even if larger value requested
    const capped = crypto.signShippingLabelToken('AUR-100', 'AWB-999', 86400);
    const cappedExp = Number(capped.split('.')[0]);
    expect(cappedExp - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(901);
    const expired = crypto.signShippingLabelToken('AUR-100', 'AWB-999', -60);
    expect(crypto.verifyShippingLabelToken(expired, 'AUR-100', 'AWB-999')).toBe(false);
  });

  it('verifies Razorpay checkout and webhook HMAC-SHA256 signatures and rejects forged tokens', () => {
    const rzpOrderId = 'order_Q1234567890abc';
    const rzpPaymentId = 'pay_Q1234567890xyz';
    const keySecret = 'rzp_live_secret_value_for_test';
    const checkoutPayload = `${rzpOrderId}|${rzpPaymentId}`;
    const validCheckoutSig = crypto.computeHmacSha256(checkoutPayload, keySecret);

    expect(crypto.verifyHmacSha256(checkoutPayload, validCheckoutSig, keySecret)).toBe(true);
    expect(
      crypto.verifyHmacSha256(checkoutPayload, 'f'.repeat(validCheckoutSig.length), keySecret),
    ).toBe(false);
    expect(
      crypto.verifyHmacSha256(`${rzpOrderId}|pay_tampered`, validCheckoutSig, keySecret),
    ).toBe(false);
    expect(
      crypto.verifyHmacSha256(`order_tampered|${rzpPaymentId}`, validCheckoutSig, keySecret),
    ).toBe(false);

    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: rzpPaymentId,
            order_id: rzpOrderId,
            amount: 149900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const webhookSecret = 'whsec_test_razorpay_987654';
    const validWhSig = crypto.computeHmacSha256(webhookBody, webhookSecret);
    expect(crypto.verifyHmacSha256(webhookBody, validWhSig, webhookSecret)).toBe(true);
    expect(crypto.verifyHmacSha256(webhookBody.replace('149900', '100'), validWhSig, webhookSecret)).toBe(
      false,
    );
    expect(crypto.verifyHmacSha256(webhookBody, '0'.repeat(validWhSig.length), webhookSecret)).toBe(
      false,
    );
  });

  it('validates uploaded review images and videos via magic bytes and rejects fake executables', () => {
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const imgRes = validateUploadedReviewMedia({
      buffer: validPng,
      originalname: 'unboxing-photo.png',
      mimetype: 'image/png',
    });
    expect(imgRes.mediaType).toBe('IMAGE');
    expect(imgRes.mimeType).toBe('image/png');

    const validMp4 = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32,
    ]);
    const vidRes = validateUploadedReviewMedia({
      buffer: validMp4,
      originalname: 'kitchen-demo.mp4',
      mimetype: 'video/mp4',
    });
    expect(vidRes.mediaType).toBe('VIDEO');
    expect(vidRes.mimeType).toBe('video/mp4');

    const validWebm = Buffer.from([
      0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81,
    ]);
    expect(
      validateUploadedReviewMedia({
        buffer: validWebm,
        originalname: 'clip.webm',
        mimetype: 'video/webm',
      }).mediaType,
    ).toBe('VIDEO');

    expect(() =>
      validateUploadedReviewMedia({
        buffer: Buffer.from('MZ\x90\x00not_a_real_media_file_123456'),
        originalname: 'malware.mp4',
        mimetype: 'video/mp4',
      }),
    ).toThrow(/Unsupported file format/i);
  });

  it('normalizes Shiprocket tracking statuses cleanly into canonical shipment states', () => {
    const sr = new ShiprocketService({} as any, crypto);
    expect(sr.mapShiprocketStatus('PICKUP GENERATED')).toBe('PICKED_UP');
    expect(sr.mapShiprocketStatus('IN TRANSIT')).toBe('IN_TRANSIT');
    expect(sr.mapShiprocketStatus('OUT FOR DELIVERY')).toBe('OUT_FOR_DELIVERY');
    expect(sr.mapShiprocketStatus('DELIVERED')).toBe('DELIVERED');
    expect(sr.mapShiprocketStatus('UNDELIVERED')).toBe('EXCEPTION');
    expect(sr.mapShiprocketStatus('RTO INITIATED')).toBe('RTO');
    expect(sr.mapShiprocketStatus('CANCELED')).toBe('CANCELLED');
  });
});
