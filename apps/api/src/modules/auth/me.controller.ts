import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedCustomer,
  CurrentCustomer,
  CustomerAuthGuard,
} from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Customer Account (/me)')
@ApiBearerAuth()
@UseGuards(CustomerAuthGuard)
@Controller('api/v1/me')
export class MeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getProfile(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const user = await this.prisma.user.findUnique({
      where: { id: customer.userId },
      select: {
        id: true,
        email: true,
        phone: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        preferredCountry: true,
        preferredCurrency: true,
        preferredLanguage: true,
        marketingOptIn: true,
        lastLoginAt: true,
        createdAt: true,
        profile: true,
        loyaltyAccount: true,
      },
    });
    return { success: true, data: user };
  }

  @Patch()
  async updateProfile(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body()
    body: {
      firstName?: string;
      lastName?: string;
      phone?: string;
      preferredCountry?: string;
      preferredCurrency?: string;
      preferredLanguage?: string;
      marketingOptIn?: boolean;
    },
  ) {
    await this.prisma.user.update({
      where: { id: customer.userId },
      data: {
        phone: body.phone,
        preferredCountry: body.preferredCountry,
        preferredCurrency: body.preferredCurrency,
        preferredLanguage: body.preferredLanguage,
        marketingOptIn: body.marketingOptIn,
      },
    });

    if (body.firstName || body.lastName) {
      await this.prisma.userProfile.upsert({
        where: { userId: customer.userId },
        update: {
          firstName: body.firstName,
          lastName: body.lastName,
        },
        create: {
          userId: customer.userId,
          firstName: body.firstName || 'Customer',
          lastName: body.lastName || '',
        },
      });
    }

    return this.getProfile(customer);
  }

  @Get('addresses')
  async listAddresses(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const addresses = await this.prisma.userAddress.findMany({
      where: { userId: customer.userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return { success: true, data: addresses };
  }

  @Post('addresses')
  async createAddress(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body()
    body: {
      label?: string;
      fullName: string;
      phone: string;
      addressLine1: string;
      addressLine2?: string;
      city: string;
      state: string;
      postalCode: string;
      countryCode: string;
      isDefault?: boolean;
    },
  ) {
    if (body.isDefault) {
      await this.prisma.userAddress.updateMany({
        where: { userId: customer.userId },
        data: { isDefault: false },
      });
    }
    const created = await this.prisma.userAddress.create({
      data: {
        userId: customer.userId,
        label: body.label || 'Home',
        fullName: body.fullName,
        phone: body.phone,
        addressLine1: body.addressLine1,
        addressLine2: body.addressLine2,
        city: body.city,
        state: body.state,
        postalCode: body.postalCode,
        countryCode: body.countryCode,
        isDefault: Boolean(body.isDefault),
      },
    });
    return { success: true, data: created };
  }

  @Delete('addresses/:id')
  async deleteAddress(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('id') id: string,
  ) {
    await this.prisma.userAddress.deleteMany({
      where: { id, userId: customer.userId },
    });
    return { success: true, data: { deleted: true } };
  }

  @Get('sessions')
  async listSessions(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const sessions = await this.prisma.userSession.findMany({
      where: { userId: customer.userId, revokedAt: null },
      select: {
        id: true,
        deviceName: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: sessions };
  }

  @Delete('sessions/:id')
  async revokeSession(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('id') id: string,
  ) {
    await this.prisma.userSession.updateMany({
      where: { id, userId: customer.userId },
      data: { revokedAt: new Date() },
    });
    return { success: true, data: { revoked: true } };
  }

  @Get('export')
  async exportData(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const user = await this.prisma.user.findUnique({
      where: { id: customer.userId },
      select: {
        id: true,
        email: true,
        phone: true,
        preferredCountry: true,
        preferredCurrency: true,
        createdAt: true,
        profile: true,
        addresses: true,
        orders: { include: { items: true } },
        reviews: {
          orderBy: { createdAt: 'desc' },
          include: {
            media: { orderBy: { sortOrder: 'asc' } },
            product: { select: { name: true, slug: true } },
          },
        },
      },
    });
    return { success: true, data: { exportedAt: new Date().toISOString(), account: user } };
  }

  @Post('delete-request')
  async requestDeletion(@CurrentCustomer() customer: AuthenticatedCustomer) {
    await this.prisma.user.update({
      where: { id: customer.userId },
      data: { status: 'DELETION_REQUESTED', deletionRequestedAt: new Date() },
    });
    return { success: true, data: { status: 'DELETION_REQUESTED' } };
  }

  @Get('notifications')
  async notifications(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const items = await this.prisma.notification.findMany({
      where: { userId: customer.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { success: true, data: items };
  }

  @Post('notifications/:id/read')
  async markRead(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('id') id: string,
  ) {
    await this.prisma.notification.updateMany({
      where: { id, userId: customer.userId },
      data: { readAt: new Date() },
    });
    return { success: true, data: { read: true } };
  }

  @Get('questions')
  async myQuestions(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const items = await this.prisma.productQuestion.findMany({
      where: { userId: customer.userId },
      include: { product: { select: { id: true, name: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: items };
  }
}
