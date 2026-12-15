import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CartService } from './cart.service';
import {
  AuthenticatedCustomer,
  CurrentCustomer,
  CustomerAuthGuard,
  OptionalCustomerAuthGuard,
} from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Cart, Wishlist & Checkout')
@Controller('api/v1')
export class CartController {
  constructor(
    private readonly cartService: CartService,
    private readonly prisma: PrismaService,
  ) {}

  @UseGuards(OptionalCustomerAuthGuard)
  @Get('cart')
  async getCart(
    @CurrentCustomer() customer?: AuthenticatedCustomer,
    @Headers('x-guest-token') guestToken?: string,
    @Query('country') country?: string,
    @Query('currency') currency?: string,
  ) {
    const data = await this.cartService.getOrCreateCart({
      userId: customer?.userId,
      guestToken,
      countryCode: country,
      currencyCode: currency,
    });
    return { success: true, data };
  }

  @UseGuards(OptionalCustomerAuthGuard)
  @Post('cart/items')
  async addItem(
    @Body()
    body: {
      productId: string;
      variantId?: string;
      quantity: number;
      countryCode?: string;
      currencyCode?: string;
    },
    @CurrentCustomer() customer?: AuthenticatedCustomer,
    @Headers('x-guest-token') guestToken?: string,
  ) {
    const data = await this.cartService.addItem({
      ...body,
      userId: customer?.userId,
      guestToken,
    });
    return { success: true, data };
  }

  @UseGuards(OptionalCustomerAuthGuard)
  @Patch('cart/items/:itemId')
  async updateItem(
    @Param('itemId') itemId: string,
    @Body() body: { quantity: number; countryCode?: string; currencyCode?: string },
    @CurrentCustomer() customer?: AuthenticatedCustomer,
    @Headers('x-guest-token') guestToken?: string,
  ) {
    const data = await this.cartService.updateItemQty({
      userId: customer?.userId,
      guestToken,
      itemId,
      quantity: body.quantity,
      countryCode: body.countryCode,
      currencyCode: body.currencyCode,
    });
    return { success: true, data };
  }

  @UseGuards(OptionalCustomerAuthGuard)
  @Post('cart/coupon')
  async applyCoupon(
    @Body()
    body: { couponCode: string | null; countryCode?: string; currencyCode?: string },
    @CurrentCustomer() customer?: AuthenticatedCustomer,
    @Headers('x-guest-token') guestToken?: string,
  ) {
    const data = await this.cartService.applyCoupon({
      userId: customer?.userId,
      guestToken,
      couponCode: body.couponCode,
      countryCode: body.countryCode,
      currencyCode: body.currencyCode,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('checkout/session')
  async prepareCheckout(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: { countryCode?: string; currencyCode?: string },
  ) {
    const data = await this.cartService.prepareCheckoutSession({
      userId: customer.userId,
      countryCode: body.countryCode || 'IN',
      currencyCode: body.currencyCode || 'INR',
    });
    return { success: true, data };
  }

  // ==================== WISHLIST ====================

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('me/wishlist')
  async getWishlist(@CurrentCustomer() customer: AuthenticatedCustomer) {
    const wl = await this.prisma.wishlist.upsert({
      where: { userId: customer.userId },
      update: {},
      create: { userId: customer.userId },
      include: {
        items: {
          include: {
            product: { include: { images: { take: 1 }, brand: true } },
          },
        },
      },
    });
    return { success: true, data: wl.items };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('me/wishlist')
  async addToWishlist(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: { productId: string },
  ) {
    const wl = await this.prisma.wishlist.upsert({
      where: { userId: customer.userId },
      update: {},
      create: { userId: customer.userId },
    });
    const item = await this.prisma.wishlistItem.upsert({
      where: {
        wishlistId_productId: { wishlistId: wl.id, productId: body.productId },
      },
      update: {},
      create: { wishlistId: wl.id, productId: body.productId },
    });
    return { success: true, data: item };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Delete('me/wishlist/:productId')
  async removeFromWishlist(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param('productId') productId: string,
  ) {
    const wl = await this.prisma.wishlist.findUnique({
      where: { userId: customer.userId },
    });
    if (wl) {
      await this.prisma.wishlistItem.deleteMany({
        where: { wishlistId: wl.id, productId },
      });
    }
    return { success: true, data: { removed: true } };
  }
}
