import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { authenticator } from 'otplib';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { RedisService } from '../../common/redis.service';
import { AuditService } from '../../common/audit.service';
import { getAdminJwtSecret, getCustomerJwtSecret } from '../../common/security-config';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly redis: RedisService,
    private readonly jwtService: JwtService,
    private readonly audit: AuditService,
  ) {}

  private async checkBruteForce(key: string): Promise<void> {
    const attempts = await this.redis.get(`bf:${key}`);
    if (attempts && Number(attempts) >= 8) {
      throw new ForbiddenException(
        'Too many failed login attempts. Please wait 15 minutes before retrying.',
      );
    }
  }

  private async recordFailedAttempt(key: string): Promise<void> {
    await this.redis.incrWithWindow(`bf:${key}`, 900);
  }

  private async clearFailedAttempts(key: string): Promise<void> {
    await this.redis.del(`bf:${key}`);
  }

  private async isChannelDeliveryConfigured(channel: 'EMAIL' | 'SMS'): Promise<boolean> {
    const codes =
      channel === 'SMS'
        ? ['SMS_PROVIDER', 'SMS', 'WHATSAPP', 'WHATSAPP_BUSINESS']
        : ['SMTP', 'TRANSACTIONAL_EMAIL'];
    const count = await this.prisma.integration.count({
      where: {
        code: { in: codes },
        status: 'CONNECTED',
        isEnabled: true,
      },
    });
    return count > 0;
  }

  async registerCustomer(
    input: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      phone?: string;
      preferredCountry?: string;
      preferredCurrency?: string;
      guestToken?: string;
    },
    meta: { ipAddress?: string; userAgent?: string } = {},
  ) {
    const email = (input.email || '').trim().toLowerCase();
    const phone = input.phone?.trim() || null;
    if (!email || !email.includes('@')) {
      throw new BadRequestException('Please enter a valid email address');
    }
    if (!input.password || input.password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }
    if (!input.firstName?.trim() || !input.lastName?.trim()) {
      throw new BadRequestException('First name and last name are required');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    if (phone) {
      const existingPhone = await this.prisma.user.findUnique({
        where: { phone },
      });
      if (existingPhone) {
        throw new ConflictException('An account with this phone already exists');
      }
    }

    const passwordHash = await this.crypto.hashPassword(input.password);
    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    const deliveryConfigured = await this.isChannelDeliveryConfigured('EMAIL');

    const user = await this.prisma.user.create({
      data: {
        email,
        phone,
        passwordHash,
        preferredCountry: input.preferredCountry || 'IN',
        preferredCurrency: input.preferredCurrency || 'INR',
        privacyConsentAt: new Date(),
        profile: {
          create: {
            firstName: input.firstName.trim(),
            lastName: input.lastName.trim(),
            displayName: `${input.firstName.trim()} ${input.lastName.trim()[0] || ''}.`,
          },
        },
        loyaltyAccount: {
          create: { pointsBalance: 100, lifetimePoints: 100, tier: 'SILVER' },
        },
      },
      include: { profile: true },
    });

    await this.prisma.userVerification.create({
      data: {
        userId: user.id,
        target: email,
        channel: 'EMAIL',
        purpose: 'REGISTER',
        codeHash: this.crypto.sha256(otpCode),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    await this.prisma.emailLog.create({
      data: {
        toEmail: email,
        subject: 'Verify your Tisuka account',
        status: deliveryConfigured ? 'QUEUED' : 'PENDING_CREDENTIALS',
      },
    });

    // When no email provider is active in production, sign the new buyer in
    // immediately so registration never traps them on an undeliverable OTP screen.
    let sessionTokens: { accessToken: string; refreshToken: string } | null = null;
    if (!deliveryConfigured) {
      const sess = await this.issueCustomerSession(user, meta, input.guestToken);
      sessionTokens = { accessToken: sess.accessToken, refreshToken: sess.refreshToken };
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.profile?.firstName,
        lastName: user.profile?.lastName,
        emailVerified: Boolean(user.emailVerifiedAt),
      },
      verificationRequired: true,
      deliveryConfigured,
      ...(sessionTokens ? sessionTokens : {}),
      devOtpPreview: process.env.NODE_ENV !== 'production' ? otpCode : undefined,
    };
  }

  async verifyCustomerOtp(input: { target: string; code: string; purpose?: string }) {
    const target = input.target.trim().toLowerCase();
    const record = await this.prisma.userVerification.findFirst({
      where: {
        target,
        purpose: input.purpose || 'REGISTER',
        verifiedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!record || record.expiresAt < new Date()) {
      throw new BadRequestException('OTP expired or invalid');
    }

    if (record.attempts >= 5) {
      throw new ForbiddenException('Maximum OTP verification attempts exceeded');
    }

    if (record.codeHash !== this.crypto.sha256(input.code.trim())) {
      await this.prisma.userVerification.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid verification code');
    }

    await this.prisma.userVerification.update({
      where: { id: record.id },
      data: { verifiedAt: new Date() },
    });

    if (record.userId) {
      await this.prisma.user.update({
        where: { id: record.userId },
        data:
          record.channel === 'EMAIL'
            ? { emailVerifiedAt: new Date() }
            : { phoneVerifiedAt: new Date() },
      });
    }

    return { verified: true };
  }

  async requestOtp(input: { target: string; channel?: 'EMAIL' | 'SMS'; purpose?: string }) {
    const rawTarget = (input.target || '').trim();
    const target = rawTarget.toLowerCase();
    if (!target) {
      throw new BadRequestException('Email or phone number is required');
    }
    const channel: 'EMAIL' | 'SMS' = input.channel || (target.includes('@') ? 'EMAIL' : 'SMS');
    const purpose = input.purpose || 'LOGIN_OTP';

    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: target }, { phone: rawTarget }, { phone: target }] },
    });
    if (purpose === 'LOGIN_OTP' && !user) {
      throw new NotFoundException('No account found for this email or phone. Please create an account first.');
    }

    const deliveryConfigured = await this.isChannelDeliveryConfigured(channel);
    if (process.env.NODE_ENV === 'production' && !deliveryConfigured) {
      return {
        sent: false,
        deliveryConfigured: false,
        message: `${channel === 'SMS' ? 'SMS/WhatsApp' : 'Email'} OTP delivery is not configured yet. Please sign in with your Email & Password.`,
      };
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));

    await this.prisma.userVerification.create({
      data: {
        userId: user?.id,
        target,
        channel,
        purpose,
        codeHash: this.crypto.sha256(code),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    return {
      sent: true,
      deliveryConfigured,
      devOtpPreview: process.env.NODE_ENV !== 'production' ? code : undefined,
    };
  }

  async loginCustomer(
    input: { email: string; password: string; guestToken?: string },
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const email = input.email.trim().toLowerCase();
    await this.checkBruteForce(`cust:${email}`);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { profile: true },
    });

    if (!user || !(await this.crypto.verifyPassword(user.passwordHash, input.password))) {
      await this.recordFailedAttempt(`cust:${email}`);
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueCustomerSession(user, meta, input.guestToken);
  }

  async loginCustomerWithOtp(
    input: { target: string; code: string; guestToken?: string },
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const target = input.target.trim().toLowerCase();
    await this.verifyCustomerOtp({ target, code: input.code, purpose: 'LOGIN_OTP' });

    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: target }, { phone: target }] },
      include: { profile: true },
    });
    if (!user) {
      throw new NotFoundException('No customer account found for this contact');
    }
    return this.issueCustomerSession(user, meta, input.guestToken);
  }

  private async mergeGuestCart(userId: string, guestToken?: string) {
    if (!guestToken) return;
    const guestCart = await this.prisma.cart.findUnique({
      where: { guestToken },
      include: { items: true },
    });
    if (!guestCart || guestCart.items.length === 0) return;

    let userCart = await this.prisma.cart.findFirst({ where: { userId } });
    if (!userCart) {
      await this.prisma.cart.update({
        where: { id: guestCart.id },
        data: { userId, guestToken: null },
      });
      return;
    }

    for (const item of guestCart.items) {
      const existing = await this.prisma.cartItem.findFirst({
        where: {
          cartId: userCart.id,
          productId: item.productId,
          variantId: item.variantId,
        },
      });
      if (existing) {
        await this.prisma.cartItem.update({
          where: { id: existing.id },
          data: { quantity: existing.quantity + item.quantity },
        });
      } else {
        await this.prisma.cartItem.create({
          data: {
            cartId: userCart.id,
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          },
        });
      }
    }
    await this.prisma.cart.delete({ where: { id: guestCart.id } });
  }

  private async issueCustomerSession(
    user: any,
    meta: { ipAddress?: string; userAgent?: string },
    guestToken?: string,
  ) {
    if (user.status === 'SUSPENDED' || user.status === 'DELETED') {
      throw new ForbiddenException('Account is suspended or closed');
    }

    await this.clearFailedAttempts(`cust:${user.email}`);
    await this.mergeGuestCart(user.id, guestToken);

    const refreshToken = this.crypto.randomToken(32);
    const session = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        refreshToken: this.crypto.sha256(refreshToken),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        deviceName: this.parseDeviceName(meta.userAgent),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        type: 'customer',
        sessionId: session.id,
      },
      {
        secret: getCustomerJwtSecret(),
        expiresIn: '1d',
      },
    );

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        preferredCountry: user.preferredCountry,
        preferredCurrency: user.preferredCurrency,
        emailVerified: Boolean(user.emailVerifiedAt),
        profile: user.profile,
      },
    };
  }

  async requestPasswordReset(emailInput: string) {
    const email = emailInput.trim().toLowerCase();
    const deliveryConfigured = await this.isChannelDeliveryConfigured('EMAIL');
    if (process.env.NODE_ENV === 'production' && !deliveryConfigured) {
      return {
        requested: false,
        deliveryConfigured: false,
        message: 'Email reset delivery is not configured yet. Please contact store support for password recovery.',
      };
    }
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      return { requested: true, deliveryConfigured };
    }
    const token = this.crypto.randomToken(24);
    await this.prisma.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash: this.crypto.sha256(token),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    return {
      requested: true,
      deliveryConfigured,
      devResetToken: process.env.NODE_ENV !== 'production' ? token : undefined,
    };
  }

  async resetPassword(token: string, newPassword: string) {
    const record = await this.prisma.passwordReset.findUnique({
      where: { tokenHash: this.crypto.sha256(token) },
    });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Reset token invalid or expired');
    }
    const passwordHash = await this.crypto.hashPassword(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      this.prisma.passwordReset.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.userSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return { reset: true };
  }

  // ==================== ADMIN AUTH & MFA ====================

  async loginAdmin(
    input: { email: string; password: string; totpCode?: string },
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const email = input.email.trim().toLowerCase();
    await this.checkBruteForce(`admin:${email}`);

    const admin = await this.prisma.adminUser.findUnique({
      where: { email },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
        permissionOverrides: { include: { permission: true } },
      },
    });

    if (!admin || !(await this.crypto.verifyPassword(admin.passwordHash, input.password))) {
      await this.recordFailedAttempt(`admin:${email}`);
      throw new UnauthorizedException('Invalid admin credentials');
    }

    if (!admin.isActive) {
      throw new ForbiddenException('Admin account disabled');
    }

    if (admin.mfaEnabled) {
      if (!input.totpCode) {
        return { mfaRequired: true, adminUserId: admin.id };
      }
      if (!admin.mfaSecretEnc) {
        throw new ForbiddenException('MFA secret missing');
      }
      const secret = this.crypto.decryptSecret(admin.mfaSecretEnc);
      const valid = authenticator.verify({ token: input.totpCode, secret });
      if (!valid) {
        await this.recordFailedAttempt(`admin:${email}`);
        throw new UnauthorizedException('Invalid MFA code');
      }
    }

    await this.clearFailedAttempts(`admin:${email}`);

    const rawSessionToken = this.crypto.randomToken(32);
    const session = await this.prisma.adminSession.create({
      data: {
        adminUserId: admin.id,
        tokenHash: this.crypto.sha256(rawSessionToken),
        mfaVerified: true,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
      },
    });

    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    await this.audit.log({
      adminUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_LOGIN',
      resource: 'admin_sessions',
      resourceId: session.id,
      ipAddress: meta.ipAddress,
    });

    const roles = admin.roles.map((r) => r.role.slug);
    const permSet = new Set<string>();
    for (const r of admin.roles) {
      for (const rp of r.role.permissions) {
        permSet.add(rp.permission.key);
      }
    }
    for (const ov of admin.permissionOverrides) {
      if (ov.allow) permSet.add(ov.permission.key);
      else permSet.delete(ov.permission.key);
    }

    const accessToken = await this.jwtService.signAsync(
      {
        sub: admin.id,
        email: admin.email,
        type: 'admin',
        sessionId: session.id,
      },
      {
        secret: getAdminJwtSecret(),
        expiresIn: '12h',
      },
    );

    return {
      mfaRequired: false,
      accessToken,
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        mfaEnabled: admin.mfaEnabled,
        roles,
        permissions: Array.from(permSet),
      },
    };
  }

  async setupAdminMfa(adminUserId: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { id: adminUserId } });
    if (!admin) throw new NotFoundException('Admin user not found');

    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(admin.email, 'Tisuka Super Admin', secret);

    await this.prisma.adminUser.update({
      where: { id: adminUserId },
      data: { mfaSecretEnc: this.crypto.encryptSecret(secret) },
    });

    return { otpauthUrl, secretPreview: this.crypto.maskSecret(secret) };
  }

  async enableAdminMfa(adminUserId: string, totpCode: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { id: adminUserId } });
    if (!admin || !admin.mfaSecretEnc) {
      throw new BadRequestException('MFA setup not initiated');
    }
    const secret = this.crypto.decryptSecret(admin.mfaSecretEnc);
    if (!authenticator.verify({ token: totpCode, secret })) {
      throw new BadRequestException('Invalid verification code');
    }
    await this.prisma.adminUser.update({
      where: { id: adminUserId },
      data: { mfaEnabled: true },
    });
    return { mfaEnabled: true };
  }

  private parseDeviceName(ua?: string): string {
    if (!ua) return 'Unknown Device';
    if (ua.includes('Mobile')) return 'Mobile Browser';
    if (ua.includes('Windows')) return 'Windows Desktop';
    if (ua.includes('Mac')) return 'macOS Desktop';
    if (ua.includes('Linux')) return 'Linux Desktop';
    return 'Web Browser';
  }
}
