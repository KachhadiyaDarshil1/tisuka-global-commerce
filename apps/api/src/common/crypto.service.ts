import { Injectable } from '@nestjs/common';
import { hash, verify, Algorithm } from '@node-rs/argon2';
import * as crypto from 'crypto';
import {
  getCsrfSecret,
  getEncryptionKeyHex,
  getShippingLabelSecret,
  isProductionMode,
} from './security-config';

@Injectable()
export class CryptoService {
  private readonly encryptionKey: Buffer;

  constructor() {
    const rawKey = getEncryptionKeyHex();
    if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
      this.encryptionKey = Buffer.from(rawKey, 'hex');
    } else if (!isProductionMode()) {
      this.encryptionKey = crypto.createHash('sha256').update(rawKey).digest();
    } else {
      throw new Error('Security configuration error: ENCRYPTION_KEY must be a valid 64-character hex string.');
    }
  }

  /**
   * Hash passwords using Argon2id as required by enterprise security standards.
   */
  async hashPassword(password: string): Promise<string> {
    return hash(password, {
      algorithm: Algorithm.Argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  }

  async verifyPassword(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  sha256(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  randomToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('hex');
  }

  encryptSecret(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  decryptSecret(ciphertext: string): string {
    const [ivHex, tagHex, dataHex] = ciphertext.split(':');
    if (!ivHex || !tagHex || !dataHex) {
      throw new Error('Malformed encrypted payload');
    }
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  maskSecret(secret: string): string {
    if (secret.length <= 6) return '******';
    return `${secret.slice(0, 3)}***${secret.slice(-3)}`;
  }

  computeHmacSha256(payload: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  }

  verifyHmacSha256(payload: string, signature: string, secret: string): boolean {
    const expected = this.computeHmacSha256(payload, secret);
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(signature, 'utf8');
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }

  issueCsrfToken(ttlSeconds = 24 * 60 * 60): string {
    const nonce = this.randomToken(24);
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const sig = this.computeHmacSha256(`${nonce}:${exp}`, getCsrfSecret());
    return `${nonce}.${exp}.${sig}`;
  }

  verifyCsrfPair(cookieToken: string, headerToken: string): boolean {
    if (!cookieToken || !headerToken) return false;
    const cookieBuf = Buffer.from(cookieToken, 'utf8');
    const headerBuf = Buffer.from(headerToken, 'utf8');
    if (cookieBuf.length !== headerBuf.length) return false;
    if (!crypto.timingSafeEqual(cookieBuf, headerBuf)) return false;

    const parts = headerToken.split('.');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return false;
    const exp = Number(parts[1]);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
    return this.verifyHmacSha256(`${parts[0]}:${exp}`, parts[2], getCsrfSecret());
  }

  signShippingLabelToken(
    orderNumber: string,
    trackingNumber: string,
    ttlSeconds = 900,
  ): string {
    const boundedTtl = Math.min(900, ttlSeconds);
    const exp = Math.floor(Date.now() / 1000) + boundedTtl;
    const payload = JSON.stringify([orderNumber, trackingNumber, exp]);
    const sig = this.computeHmacSha256(payload, getShippingLabelSecret());
    return `${exp}.${sig}`;
  }

  verifyShippingLabelToken(
    token: string,
    orderNumber: string,
    trackingNumber: string,
  ): boolean {
    const parts = (token || '').split('.');
    if (parts.length !== 2) return false;
    const exp = Number(parts[0]);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
    const payload = JSON.stringify([orderNumber, trackingNumber, exp]);
    return this.verifyHmacSha256(payload, parts[1], getShippingLabelSecret());
  }
}
