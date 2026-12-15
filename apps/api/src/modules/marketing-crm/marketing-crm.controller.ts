import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@gcp/shared';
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

@ApiTags('Marketing, CRM & Support')
@Controller('api/v1')
export class MarketingCrmController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('newsletter/subscribe')
  async subscribeNewsletter(
    @Body() body: { email: string; countryCode?: string },
  ) {
    const email = body.email.trim().toLowerCase();
    const sub = await this.prisma.newsletterSubscriber.upsert({
      where: { email },
      update: { isActive: true, countryCode: body.countryCode || 'IN' },
      create: { email, countryCode: body.countryCode || 'IN' },
    });
    return { success: true, data: sub };
  }

  @Post('contact')
  async submitContact(
    @Body() body: { name: string; email: string; subject: string; message: string },
  ) {
    const data = await this.prisma.contactSubmission.create({ data: body });
    return { success: true, data };
  }

  // ==================== CUSTOMER SUPPORT TICKETS ====================

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('me/support-tickets')
  async myTickets(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const data = await this.prisma.supportTicket.findMany({
      where: { userId: customer.userId },
      include: { messages: { where: { isInternal: false }, orderBy: { createdAt: 'asc' } } },
      orderBy: { updatedAt: 'desc' },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('me/support-tickets')
  async createTicket(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body()
    body: {
      subject: string;
      category?: string;
      priority?: string;
      orderNumber?: string;
      message: string;
    },
  ) {
    const ticketNumber = `TKT-${Math.floor(100000 + Math.random() * 900000)}`;
    const ticket = await this.prisma.supportTicket.create({
      data: {
        ticketNumber,
        userId: customer.userId,
        orderNumber: body.orderNumber || null,
        subject: body.subject,
        category: body.category || 'ORDER_HELP',
        priority: body.priority || 'MEDIUM',
        status: 'OPEN',
        messages: {
          create: {
            senderType: 'CUSTOMER',
            senderId: customer.userId,
            body: body.message,
          },
        },
      },
      include: { messages: true },
    });
    return { success: true, data: ticket };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('me/support-tickets/:id/messages')
  async replyMyTicket(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('id') id: string,
    @Body() body: { message: string },
  ) {
    const text = (body?.message || '').trim();
    if (!text || text.length > 4000) {
      throw new BadRequestException('Reply message is required and must be under 4000 characters');
    }
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id, userId: customer.userId },
    });
    if (!ticket) {
      throw new NotFoundException('Support ticket not found');
    }
    if (ticket.status === 'CLOSED') {
      throw new BadRequestException('Closed tickets cannot accept new replies; please open a new ticket');
    }
    const nextStatus =
      ticket.status === 'WAITING_CUSTOMER' || ticket.status === 'RESOLVED' ? 'OPEN' : ticket.status;
    const msg = await this.prisma.$transaction(async (tx) => {
      const created = await tx.supportMessage.create({
        data: {
          ticketId: id,
          senderType: 'CUSTOMER',
          senderId: customer.userId,
          body: text,
          isInternal: false,
        },
      });
      await tx.supportTicket.update({
        where: { id },
        data: { status: nextStatus, updatedAt: new Date() },
      });
      return created;
    });
    return { success: true, data: msg };
  }

  // ==================== ADMIN MARKETING ====================

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_VIEW)
  @Get('admin/marketing')
  async adminMarketingOverview() {
    const [coupons, promotions, campaigns, giftCards, abandonedCarts, subscribers, promotionHistory, reminderLogs, smtpIntegration] =
      await Promise.all([
        this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } }),
        this.prisma.promotion.findMany({ orderBy: { createdAt: 'desc' } }),
        this.prisma.campaign.findMany({
          include: { _count: { select: { events: true } } },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.giftCard.findMany({ orderBy: { createdAt: 'desc' } }),
        this.prisma.abandonedCart.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
        this.prisma.newsletterSubscriber.count({ where: { isActive: true } }),
        this.prisma.auditLog.findMany({
          where: { resource: 'promotions' },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
        this.prisma.emailLog.findMany({
          where: { subject: { contains: 'Complete your prepaid checkout' } },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        this.prisma.integration.findUnique({ where: { code: 'SMTP' } }),
      ]);

    const enrichedAbandoned = abandonedCarts.map((c) => {
      const log = reminderLogs.find((l) => c.email && l.toEmail.toLowerCase() === c.email.toLowerCase());
      return {
        ...c,
        lastReminderAt: log?.createdAt || null,
        deliveryStatus: log?.status || (c.reminderSent ? 'QUEUED' : 'NOT_SENT'),
        deliveryError: log?.error || null,
      };
    });

    return {
      success: true,
      data: {
        coupons,
        promotions,
        campaigns,
        giftCards,
        abandonedCarts: enrichedAbandoned,
        subscribers,
        promotionHistory,
        messagingStatus: {
          smtpConnected: Boolean(smtpIntegration?.isEnabled && smtpIntegration?.status === 'CONNECTED'),
          smtpStatus: smtpIntegration?.status || 'PENDING_CREDENTIALS',
        },
      },
    };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Post('admin/marketing/coupons')
  async createCoupon(@Body() body: any) {
    const data = await this.prisma.coupon.create({
      data: {
        code: body.code.trim().toUpperCase(),
        name: body.name,
        discountType: body.discountType || 'PERCENTAGE',
        discountValue: body.discountValue,
        minOrderAmount: body.minOrderAmount || 0,
        maxDiscountAmt: body.maxDiscountAmt || null,
        usageLimit: body.usageLimit || null,
        firstOrderOnly: Boolean(body.firstOrderOnly),
        isActive: body.isActive ?? true,
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Post('admin/marketing/campaigns')
  async createCampaign(@Body() body: any) {
    const data = await this.prisma.campaign.create({
      data: {
        name: body.name,
        channel: body.channel || 'EMAIL',
        status: body.status || 'DRAFT',
        utmSource: body.utmSource,
        utmMedium: body.utmMedium,
        utmCampaign: body.utmCampaign,
        content: body.content || {},
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Post('admin/marketing/gift-cards')
  async createGiftCard(@Body() body: { code?: string; balance: number; recipientEmail?: string; currencyCode?: string }) {
    const code = (body.code || `GC-${Math.random().toString(36).slice(2, 10)}`).toUpperCase();
    const data = await this.prisma.giftCard.create({
      data: {
        code,
        initialBalance: body.balance,
        currentBalance: body.balance,
        currencyCode: body.currencyCode || 'INR',
        recipientEmail: body.recipientEmail,
      },
    });
    return { success: true, data };
  }

  // ==================== ADMIN CUSTOMERS & CRM & SUPPORT ====================

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.CUSTOMERS_VIEW)
  @Get('admin/customers')
  async adminCustomers() {
    const customers = await this.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        phone: true,
        status: true,
        preferredCountry: true,
        preferredCurrency: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
        profile: true,
        loyaltyAccount: true,
        orders: { select: { totalAmount: true, paymentStatus: true, placedAt: true } },
        _count: { select: { orders: true, supportTickets: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const enriched = customers.map((c) => {
      const ltv = c.orders
        .filter((o) => o.paymentStatus === 'PAID')
        .reduce((s, o) => s + Number(o.totalAmount), 0);
      return { ...c, lifetimeValue: ltv };
    });

    const segments = await this.prisma.customerSegment.findMany({
      include: { _count: { select: { members: true } } },
    });

    return { success: true, data: { customers: enriched, segments } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.CUSTOMERS_EDIT)
  @Post('admin/customers/:id/notes')
  async addCustomerNote(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { note: string },
  ) {
    const data = await this.prisma.customerNote.create({
      data: { userId: id, adminUserId: admin.adminUserId, note: body.note },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SUPPORT_MANAGE)
  @Get('admin/support')
  async adminSupport() {
    const [tickets, contacts] = await Promise.all([
      this.prisma.supportTicket.findMany({
        include: {
          user: { select: { email: true, profile: true } },
          messages: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.contactSubmission.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
    ]);
    return { success: true, data: { tickets, contacts } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SUPPORT_MANAGE)
  @Post('admin/support/:id/reply')
  async adminReplyTicket(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { message: string; isInternal?: boolean; status?: string },
  ) {
    const text = (body?.message || '').trim();
    if (!text || text.length > 4000) {
      throw new BadRequestException('Reply message is required and must be under 4000 characters');
    }
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) {
      throw new NotFoundException('Support ticket not found');
    }
    const msg = await this.prisma.supportMessage.create({
      data: {
        ticketId: id,
        senderType: 'STAFF',
        senderId: admin.adminUserId,
        body: text,
        isInternal: Boolean(body.isInternal),
      },
    });
    await this.prisma.supportTicket.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        updatedAt: new Date(),
      },
    });
    return { success: true, data: msg };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Patch('admin/marketing/coupons/:id')
  async toggleCoupon(
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
  ) {
    const data = await this.prisma.coupon.update({
      where: { id },
      data: { isActive: body.isActive },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Delete('admin/marketing/coupons/:id')
  async deleteCoupon(@Param('id') id: string) {
    await this.prisma.coupon.delete({ where: { id } });
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Post('admin/marketing/promotions')
  async createPromotion(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body()
    body: {
      name: string;
      type?: string;
      discountPct: number;
      isActive?: boolean;
      startsAt?: string | null;
      endsAt?: string | null;
      targetFilter?: Record<string, any>;
    },
  ) {
    const cleanName = (body.name || '').trim();
    const pct = Number(body.discountPct);
    if (!cleanName) throw new BadRequestException('Promotion name is required');
    if (!Number.isFinite(pct) || pct <= 0 || pct > 90) {
      throw new BadRequestException('Promotion discount percentage must be between 0.01 and 90');
    }
    const startsAt = body.startsAt ? new Date(body.startsAt) : null;
    const endsAt = body.endsAt ? new Date(body.endsAt) : null;
    if (startsAt && endsAt && endsAt <= startsAt) {
      throw new BadRequestException('Promotion end date must be after start date');
    }

    const data = await this.prisma.promotion.create({
      data: {
        name: cleanName,
        type: (body.type || 'FLASH_SALE').trim().toUpperCase(),
        discountPct: pct,
        targetFilter: body.targetFilter || {},
        isActive: body.isActive ?? true,
        startsAt,
        endsAt,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: 'PROMOTION_CREATED',
        resource: 'promotions',
        resourceId: data.id,
        afterData: {
          name: data.name,
          type: data.type,
          discountPct: Number(data.discountPct),
          isActive: data.isActive,
          startsAt: data.startsAt,
          endsAt: data.endsAt,
        },
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Patch('admin/marketing/promotions/:id')
  async updatePromotion(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      type?: string;
      discountPct?: number;
      isActive?: boolean;
      startsAt?: string | null;
      endsAt?: string | null;
      targetFilter?: Record<string, any>;
    },
  ) {
    const existing = await this.prisma.promotion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promotion not found');

    const cleanName = body.name !== undefined ? body.name.trim() : existing.name;
    if (!cleanName) throw new BadRequestException('Promotion name cannot be empty');

    const pct = body.discountPct !== undefined ? Number(body.discountPct) : Number(existing.discountPct);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 90) {
      throw new BadRequestException('Promotion discount percentage must be between 0.01 and 90');
    }

    const startsAt =
      body.startsAt === null
        ? null
        : body.startsAt !== undefined
        ? new Date(body.startsAt)
        : existing.startsAt;
    const endsAt =
      body.endsAt === null
        ? null
        : body.endsAt !== undefined
        ? new Date(body.endsAt)
        : existing.endsAt;
    if (startsAt && endsAt && endsAt <= startsAt) {
      throw new BadRequestException('Promotion end date must be after start date');
    }

    const data = await this.prisma.promotion.update({
      where: { id },
      data: {
        name: cleanName,
        ...(body.type ? { type: body.type.trim().toUpperCase() } : {}),
        discountPct: pct,
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
        ...(body.startsAt !== undefined ? { startsAt } : {}),
        ...(body.endsAt !== undefined ? { endsAt } : {}),
        ...(body.targetFilter !== undefined ? { targetFilter: body.targetFilter } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: 'PROMOTION_UPDATED',
        resource: 'promotions',
        resourceId: id,
        beforeData: {
          name: existing.name,
          type: existing.type,
          discountPct: Number(existing.discountPct),
          isActive: existing.isActive,
          startsAt: existing.startsAt,
          endsAt: existing.endsAt,
        },
        afterData: {
          name: data.name,
          type: data.type,
          discountPct: Number(data.discountPct),
          isActive: data.isActive,
          startsAt: data.startsAt,
          endsAt: data.endsAt,
        },
      },
    });

    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Patch('admin/marketing/campaigns/:id')
  async updateCampaignStatus(
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    const data = await this.prisma.campaign.update({
      where: { id },
      data: { status: body.status },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Post('admin/marketing/abandoned/:id/remind')
  async sendAbandonedReminder(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body?: { retry?: boolean },
  ) {
    const existing = await this.prisma.abandonedCart.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Abandoned cart record not found');
    if (existing.recoveredAt) {
      throw new BadRequestException('Cart has already been recovered into a paid order');
    }
    if (!existing.email) {
      throw new BadRequestException('Abandoned cart has no customer email address to notify');
    }

    const latestLog = await this.prisma.emailLog.findFirst({
      where: {
        toEmail: existing.email,
        subject: { contains: 'Complete your prepaid checkout' },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existing.reminderSent) {
      const canRetry =
        Boolean(body?.retry) &&
        latestLog &&
        ['FAILED', 'PENDING_PROVIDER'].includes(latestLog.status);
      if (!canRetry) {
        throw new BadRequestException(
          'Reminder already sent for this abandoned cart (duplicate reminder blocked)',
        );
      }
    }

    const smtp = await this.prisma.integration.findUnique({ where: { code: 'SMTP' } });
    const smtpConnected = Boolean(smtp?.isEnabled && smtp?.status === 'CONNECTED');
    const logStatus = smtpConnected ? 'QUEUED' : 'PENDING_PROVIDER';
    const logError = smtpConnected
      ? null
      : 'SMTP integration is not connected (pending credentials); email not delivered.';

    const [cart, emailLog] = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.abandonedCart.update({
        where: { id },
        data: { reminderSent: true },
      });
      const createdLog = await tx.emailLog.create({
        data: {
          toEmail: existing.email!,
          subject: 'Complete your prepaid checkout at Tisuka',
          status: logStatus,
          provider: 'SMTP',
          error: logError,
        },
      });
      return [updated, createdLog];
    });

    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: body?.retry ? 'ABANDONED_CART_REMINDER_RETRY' : 'ABANDONED_CART_REMINDER',
        resource: 'abandoned_carts',
        resourceId: id,
        afterData: {
          email: existing.email,
          deliveryStatus: emailLog.status,
          delivered: false,
        },
      },
    });

    return {
      success: true,
      data: {
        ...cart,
        deliveryStatus: emailLog.status,
        deliveryError: emailLog.error,
        lastReminderAt: emailLog.createdAt,
        delivered: false,
        providerConfigured: smtpConnected,
      },
    };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_VIEW)
  @Get('admin/loyalty')
  async adminLoyalty() {
    const accounts = await this.prisma.loyaltyAccount.findMany({
      include: {
        user: { select: { email: true, profile: true } },
        transactions: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: { pointsBalance: 'desc' },
    });
    return { success: true, data: accounts };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Post('admin/loyalty/adjust')
  async adjustLoyalty(
    @Body() body: { loyaltyAccountId: string; pointsDelta: number; reason: string },
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const acc = await tx.loyaltyAccount.update({
        where: { id: body.loyaltyAccountId },
        data: {
          pointsBalance: { increment: body.pointsDelta },
          ...(body.pointsDelta > 0 ? { lifetimePoints: { increment: body.pointsDelta } } : {}),
        },
      });
      await tx.loyaltyTransaction.create({
        data: {
          loyaltyAccountId: acc.id,
          pointsDelta: body.pointsDelta,
          reason: body.reason,
        },
      });
      return acc;
    });
    return { success: true, data: updated };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.CUSTOMERS_EDIT)
  @Post('admin/crm/segments')
  async createSegment(@Body() body: { name: string; description?: string; criteria?: any }) {
    const data = await this.prisma.customerSegment.create({
      data: {
        name: body.name,
        description: body.description,
        criteria: body.criteria || {},
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.CUSTOMERS_VIEW)
  @Get('admin/customers/:id')
  async getCustomerDetail(@Param('id') id: string) {
    const data = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        phone: true,
        status: true,
        preferredCountry: true,
        preferredCurrency: true,
        profile: true,
        addresses: true,
        loyaltyAccount: true,
        orders: { orderBy: { placedAt: 'desc' } },
        customerNotes: { orderBy: { createdAt: 'desc' }, include: { adminUser: { select: { email: true } } } },
        supportTickets: { orderBy: { createdAt: 'desc' } },
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SUPPORT_MANAGE)
  @Patch('admin/support/:id')
  async adminUpdateTicket(
    @Param('id') id: string,
    @Body() body: { status?: string; priority?: string },
  ) {
    const data = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.priority ? { priority: body.priority } : {}),
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SUPPORT_MANAGE)
  @Patch('admin/support/contacts/:id')
  async updateContactStatus(
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    const data = await this.prisma.contactSubmission.update({
      where: { id },
      data: { status: body.status },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Get('admin/notifications/overview')
  async adminNotificationsOverview() {
    const [templates, emailLogs, smsLogs, whatsappLogs, integrations] = await Promise.all([
      this.prisma.notificationTemplate.findMany({ orderBy: { code: 'asc' } }),
      this.prisma.emailLog.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
      this.prisma.smsLog.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
      this.prisma.whatsappLog.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
      this.prisma.integration.findMany({
        where: { category: 'COMMUNICATION' },
        select: { code: true, name: true, isEnabled: true, status: true },
      }),
    ]);
    return {
      success: true,
      data: {
        templates,
        emailLogs,
        smsLogs,
        whatsappLogs,
        providers: integrations,
        supportedVariables: [
          'customerName',
          'orderNumber',
          'totalAmount',
          'currencyCode',
          'trackingNumber',
          'supportEmail',
        ],
      },
    };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Post('admin/notifications/templates')
  async upsertNotificationTemplate(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() body: { code: string; channel: string; subject?: string; body: string; isActive?: boolean },
  ) {
    const cleanCode = (body.code || '').trim().toUpperCase();
    const cleanChannel = (body.channel || 'EMAIL').trim().toUpperCase();
    const rawBody = (body.body || '').trim();

    if (!/^[A-Z0-9_]{3,64}$/.test(cleanCode)) {
      throw new BadRequestException(
        'Template code must be 3–64 characters using A-Z, 0-9, or underscore',
      );
    }
    if (!['EMAIL', 'SMS', 'WHATSAPP', 'PUSH', 'IN_APP'].includes(cleanChannel)) {
      throw new BadRequestException('Invalid notification channel');
    }
    if (!rawBody || rawBody.length > 10000) {
      throw new BadRequestException('Template body is required (max 10,000 chars)');
    }
    if (/<\s*script|javascript:|constructor|__proto__|eval\s*\(/i.test(rawBody)) {
      throw new BadRequestException('Unsafe script or prototype execution syntax is forbidden in templates');
    }

    const data = await this.prisma.notificationTemplate.upsert({
      where: { code: cleanCode },
      update: {
        channel: cleanChannel,
        subject: body.subject?.trim() || null,
        body: rawBody,
        isActive: body.isActive ?? true,
      },
      create: {
        code: cleanCode,
        channel: cleanChannel,
        subject: body.subject?.trim() || null,
        body: rawBody,
        isActive: body.isActive ?? true,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: 'NOTIFICATION_TEMPLATE_SAVED',
        resource: 'notification_templates',
        resourceId: data.id,
        afterData: { code: data.code, channel: data.channel, isActive: data.isActive },
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Patch('admin/notifications/templates/:id')
  async toggleNotificationTemplate(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
  ) {
    const existing = await this.prisma.notificationTemplate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Notification template not found');
    const data = await this.prisma.notificationTemplate.update({
      where: { id },
      data: { isActive: Boolean(body.isActive) },
    });
    await this.prisma.auditLog.create({
      data: {
        adminUserId: admin.adminUserId,
        actorEmail: admin.email,
        action: 'NOTIFICATION_TEMPLATE_TOGGLED',
        resource: 'notification_templates',
        resourceId: id,
        beforeData: { isActive: existing.isActive },
        afterData: { isActive: data.isActive },
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Post('admin/notifications/templates/:id/test-send')
  async testSendNotificationTemplate(
    @Param('id') id: string,
    @Body() body: { toEmail?: string; variables?: Record<string, string> },
  ) {
    const tpl = await this.prisma.notificationTemplate.findUnique({ where: { id } });
    if (!tpl) throw new NotFoundException('Notification template not found');
    if (!tpl.isActive) {
      throw new BadRequestException('Activate this template before triggering a test send');
    }

    const providerCode = tpl.channel === 'EMAIL' ? 'SMTP' : tpl.channel;
    const provider = await this.prisma.integration.findUnique({ where: { code: providerCode } });
    if (!provider || !provider.isEnabled || provider.status !== 'CONNECTED') {
      throw new BadRequestException(
        `Provider ${providerCode} is not configured and connected. Configure authorized credentials in Integrations before sending live tests.`,
      );
    }
    if (tpl.channel === 'EMAIL' && !body.toEmail?.trim()) {
      throw new BadRequestException('Recipient email address is required for EMAIL test send');
    }

    const vars = body.variables || {};
    const renderedSubject = (tpl.subject || tpl.code).replace(
      /\{\{([a-zA-Z0-9_]+)\}\}/g,
      (_, k) => String(vars[k] ?? `{{${k}}}`),
    );
    const log = await this.prisma.emailLog.create({
      data: {
        toEmail: (body.toEmail || 'admin@aureliaglobal.com').trim(),
        subject: `[TEST] ${renderedSubject}`,
        status: 'QUEUED',
        provider: providerCode,
      },
    });
    return { success: true, data: log };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MARKETING_MANAGE)
  @Post('admin/notifications/broadcast')
  async broadcastCustomerNotification(
    @Body() body: { title: string; message: string; type?: string },
  ) {
    const users = await this.prisma.user.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true },
    });
    if (users.length > 0) {
      await this.prisma.notification.createMany({
        data: users.map((u) => ({
          userId: u.id,
          title: body.title,
          message: body.message,
          type: body.type || 'PROMOTION',
        })),
      });
    }
    return { success: true, data: { notifiedCount: users.length } };
  }
}
