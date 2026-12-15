import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GlobalCommerceService } from '../global-commerce/global-commerce.service';
import { InventoryService } from '../inventory/inventory.service';
import * as crypto from 'crypto';

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly globalCommerce: GlobalCommerceService,
    private readonly inventory: InventoryService,
  ) {}

  async getOrCreateCart(params: {
    userId?: string;
    guestToken?: string;
    countryCode?: string;
    currencyCode?: string;
  }) {
    let cart = params.userId
      ? await this.prisma.cart.findFirst({
          where: { userId: params.userId },
          include: {
            items: {
              include: {
                product: {
                  include: {
                    images: { take: 1 },
                    inventoryItems: true,
                    categories: { include: { category: { include: { parent: true } } } },
                  },
                },
                variant: true,
              },
            },
          },
        })
      : params.guestToken
        ? await this.prisma.cart.findUnique({
            where: { guestToken: params.guestToken },
            include: {
              items: {
                include: {
                  product: { include: { images: { take: 1 }, inventoryItems: true } },
                  variant: true,
                },
              },
            },
          })
        : null;

    if (!cart) {
      cart = await this.prisma.cart.create({
        data: {
          userId: params.userId || null,
          guestToken: params.userId ? null : params.guestToken || crypto.randomUUID(),
          countryCode: (params.countryCode || 'IN').toUpperCase(),
          currencyCode: (params.currencyCode || 'INR').toUpperCase(),
        },
        include: {
          items: {
            include: {
              product: { include: { images: { take: 1 }, inventoryItems: true } },
              variant: true,
            },
          },
        },
      });
    }

    return this.buildCartSummary(cart, params.countryCode, params.currencyCode);
  }

  private async assertCartInventoryAvailability(
    candidateItems: Array<{ productId: string; variantId?: string | null; quantity: number }>,
  ) {
    const demandMap = new Map<string, { productId: string; variantId: string | null; quantity: number }>();
    const addDemand = (productId: string, variantId: string | null, qty: number) => {
      const key = `${productId}:${variantId || 'BASE'}`;
      const cur = demandMap.get(key);
      if (cur) cur.quantity += qty;
      else demandMap.set(key, { productId, variantId, quantity: qty });
    };

    for (const item of candidateItems) {
      const prod = await this.prisma.product.findUnique({
        where: { id: item.productId },
        include: { bundleParents: true },
      });
      if (!prod || prod.status !== 'ACTIVE') {
        throw new NotFoundException('Product not found or unavailable');
      }
      if (prod.productType === 'BUNDLE' || prod.bundleParents.length > 0) {
        if (prod.bundleParents.length === 0) {
          throw new BadRequestException(`Bundle ${prod.name} has no components`);
        }
        for (const bp of prod.bundleParents) {
          addDemand(bp.componentId, bp.componentVariantId || null, item.quantity * bp.quantity);
        }
      } else {
        addDemand(item.productId, item.variantId || null, item.quantity);
      }
    }

    for (const req of demandMap.values()) {
      const invRows = await this.prisma.inventoryItem.findMany({
        where: {
          productId: req.productId,
          ...(req.variantId ? { variantId: req.variantId } : {}),
        },
      });
      const maxSingleWh = invRows.reduce((max, r) => Math.max(max, Math.max(0, r.onHand - r.reserved)), 0);
      if (maxSingleWh < req.quantity) {
        throw new BadRequestException('Requested quantity exceeds available component inventory');
      }
    }
  }

  async addItem(params: {
    userId?: string;
    guestToken?: string;
    productId: string;
    variantId?: string;
    quantity: number;
    countryCode?: string;
    currencyCode?: string;
  }) {
    const qty = Math.max(1, Math.round(params.quantity || 1));
    const product = await this.prisma.product.findUnique({
      where: { id: params.productId },
      include: { variants: true, inventoryItems: true, bundleParents: true },
    });
    if (!product || product.status !== 'ACTIVE') {
      throw new NotFoundException('Product not found or unavailable');
    }

    const variant = params.variantId
      ? product.variants.find((v) => v.id === params.variantId)
      : product.variants.find((v) => v.isDefault) || product.variants[0];

    const summary = await this.getOrCreateCart(params);
    const unitPriceInr = variant ? Number(variant.price) : Number(product.basePrice);

    const existingItem = await this.prisma.cartItem.findFirst({
      where: {
        cartId: summary.id,
        productId: product.id,
        variantId: variant?.id || null,
      },
    });

    const projected = (summary.items || []).map((i: any) => ({
      productId: i.productId,
      variantId: i.variantId || null,
      quantity: i.id === existingItem?.id ? i.quantity + qty : i.quantity,
    }));
    if (!existingItem) {
      projected.push({ productId: product.id, variantId: variant?.id || null, quantity: qty });
    }
    await this.assertCartInventoryAvailability(projected);

    if (existingItem) {
      await this.prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: existingItem.quantity + qty, unitPrice: unitPriceInr },
      });
    } else {
      await this.prisma.cartItem.create({
        data: {
          cartId: summary.id,
          productId: product.id,
          variantId: variant?.id || null,
          quantity: qty,
          unitPrice: unitPriceInr,
        },
      });
    }

    return this.getOrCreateCart({
      userId: params.userId,
      guestToken: summary.guestToken || params.guestToken,
      countryCode: params.countryCode,
      currencyCode: params.currencyCode,
    });
  }

  async updateItemQty(params: {
    userId?: string;
    guestToken?: string;
    itemId: string;
    quantity: number;
    countryCode?: string;
    currencyCode?: string;
  }) {
    const summary = await this.getOrCreateCart(params);
    if (params.quantity <= 0) {
      await this.prisma.cartItem.deleteMany({
        where: { id: params.itemId, cartId: summary.id },
      });
    } else {
      const targetQty = Math.round(params.quantity);
      const item = await this.prisma.cartItem.findFirst({
        where: { id: params.itemId, cartId: summary.id },
      });
      if (!item) {
        throw new NotFoundException('Cart item not found in your active cart');
      }
      const projected = (summary.items || []).map((i: any) => ({
        productId: i.productId,
        variantId: i.variantId || null,
        quantity: i.id === params.itemId ? targetQty : i.quantity,
      }));
      await this.assertCartInventoryAvailability(projected);
      await this.prisma.cartItem.updateMany({
        where: { id: params.itemId, cartId: summary.id },
        data: { quantity: targetQty },
      });
    }
    return this.getOrCreateCart(params);
  }

  async applyCoupon(params: {
    userId?: string;
    guestToken?: string;
    couponCode: string | null;
    countryCode?: string;
    currencyCode?: string;
  }) {
    const summary = await this.getOrCreateCart(params);
    if (!params.couponCode) {
      await this.prisma.cart.update({
        where: { id: summary.id },
        data: { couponCode: null },
      });
      return this.getOrCreateCart(params);
    }

    const code = params.couponCode.trim().toUpperCase();
    const coupon = await this.prisma.coupon.findUnique({ where: { code } });
    if (!coupon || !coupon.isActive) {
      throw new BadRequestException('Invalid or inactive coupon code');
    }
    if (coupon.startsAt && coupon.startsAt > new Date()) {
      throw new BadRequestException('Coupon is not yet active');
    }
    if (coupon.endsAt && coupon.endsAt < new Date()) {
      throw new BadRequestException('Coupon has expired');
    }
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }
    if (summary.subtotalInr < Number(coupon.minOrderAmount)) {
      throw new BadRequestException(
        `Minimum order amount of ₹${Number(coupon.minOrderAmount)} required for ${code}`,
      );
    }

    await this.prisma.cart.update({
      where: { id: summary.id },
      data: { couponCode: code },
    });
    return this.getOrCreateCart(params);
  }

  async buildCartSummary(cart: any, countryOverride?: string, currencyOverride?: string) {
    const countryCode = (countryOverride || cart.countryCode || 'IN').toUpperCase();
    const ctx = await this.globalCommerce.getCommerceContext(
      countryCode,
      currencyOverride || cart.currencyCode,
    );
    const rate = ctx.exchangeRate || 1;
    const currencyCode = ctx.activeCurrency?.code || 'INR';

    const priceResolver = await this.globalCommerce.createRegionalPriceResolver({
      productIds: (cart.items || []).map((i: any) => i.productId),
      countryCode,
      currencyCode,
      exchangeRate: rate,
    });

    const items = (cart.items || []).map((item: any) => {
      const fallbackBaseInr = item.variant
        ? Number(item.variant.price)
        : Number(item.product?.basePrice ?? item.unitPrice);
      const fallbackMrpInr = item.variant
        ? Number(item.variant.mrp)
        : Number(item.product?.mrp ?? fallbackBaseInr);
      const resolved = priceResolver.resolve({
        productId: item.productId,
        variantId: item.variantId,
        baseInr: fallbackBaseInr,
        mrpInr: fallbackMrpInr,
      });
      const unitInr = resolved.priceInr;
      const lineInr = Number((unitInr * item.quantity).toFixed(2));
      const unitPrice = resolved.price;
      const lineTotal = Number((unitPrice * item.quantity).toFixed(2));
      return {
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        sku: item.variant?.sku || item.product.sku,
        name: item.product.name,
        slug: item.product.slug,
        variantTitle: item.variant?.title || null,
        imageUrl: item.variant?.imageUrl || item.product.images?.[0]?.url,
        quantity: item.quantity,
        unitPriceInr: unitInr,
        unitPrice,
        lineTotalInr: lineInr,
        lineTotal,
        priceSource: resolved.priceSource,
        priceListName: resolved.priceListName,
        taxMode: resolved.taxMode,
        weightGrams: item.variant?.weightGrams || item.product.weightGrams || 500,
        categorySlugs: (item.product.categories || []).flatMap((c: any) =>
          [c.category?.slug, c.category?.parent?.slug].filter(Boolean),
        ),
      };
    });

    const subtotalInr = Number(
      items.reduce((s: number, i: any) => s + i.lineTotalInr, 0).toFixed(2),
    );
    const subtotal = Number(
      items.reduce((s: number, i: any) => s + i.lineTotal, 0).toFixed(2),
    );

    let couponDiscountInr = 0;
    let promoDiscountInr = 0;
    let appliedPromotionName: string | null = null;
    const now = new Date();
    let paidOrdersCount: number | null = null;
    const getPaidCount = async () => {
      if (!cart.userId) return null;
      if (paidOrdersCount === null) {
        paidOrdersCount = await this.prisma.order.count({
          where: { userId: cart.userId, paymentStatus: 'PAID' },
        });
      }
      return paidOrdersCount;
    };

    if (cart.couponCode && subtotalInr > 0) {
      const coupon = await this.prisma.coupon.findUnique({
        where: { code: cart.couponCode },
      });
      const firstOrderOk =
        !coupon?.firstOrderOnly || ((await getPaidCount()) ?? 1) === 0;
      if (
        coupon &&
        coupon.isActive &&
        firstOrderOk &&
        (!coupon.startsAt || coupon.startsAt <= now) &&
        (!coupon.endsAt || coupon.endsAt >= now) &&
        (!coupon.usageLimit || coupon.usedCount < coupon.usageLimit) &&
        subtotalInr >= Number(coupon.minOrderAmount)
      ) {
        if (coupon.discountType === 'PERCENTAGE') {
          couponDiscountInr = (subtotalInr * Number(coupon.discountValue)) / 100;
          if (coupon.maxDiscountAmt) {
            couponDiscountInr = Math.min(couponDiscountInr, Number(coupon.maxDiscountAmt));
          }
        } else {
          couponDiscountInr = Math.min(subtotalInr, Number(coupon.discountValue));
        }
      }
    }

    // Evaluate scheduled auto-apply promotions securely on backend (never stack duplicate discounts)
    if (subtotalInr > 0) {
      const activePromos = await this.prisma.promotion.findMany({
        where: {
          isActive: true,
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
          ],
        },
        orderBy: { discountPct: 'desc' },
      });
      for (const promo of activePromos) {
        const filter = (promo.targetFilter || {}) as Record<string, any>;
        if (!filter.autoApply) continue;
        if (
          Array.isArray(filter.countries) &&
          filter.countries.length > 0 &&
          !filter.countries.map((c: any) => String(c).toUpperCase()).includes(countryCode)
        ) {
          continue;
        }
        if (filter.minOrderAmount && subtotalInr < Number(filter.minOrderAmount)) continue;
        if (filter.customerEligibility && filter.customerEligibility !== 'ALL') {
          const paidCnt = await getPaidCount();
          if (paidCnt === null) continue;
          if (filter.customerEligibility === 'FIRST_ORDER' && paidCnt > 0) continue;
          if (filter.customerEligibility === 'REPEAT_CUSTOMER' && paidCnt === 0) continue;
        }
        let matchingSubtotal = subtotalInr;
        if (filter.productSlug || filter.categorySlug) {
          const matchedItems = items.filter((i: any) => {
            const pOk = !filter.productSlug || i.slug === String(filter.productSlug);
            const cOk =
              !filter.categorySlug ||
              (i.categorySlugs || []).includes(String(filter.categorySlug));
            return pOk && cOk;
          });
          if (matchedItems.length === 0) continue;
          matchingSubtotal = matchedItems.reduce((s: number, i: any) => s + i.lineTotalInr, 0);
        }
        let candidate = (matchingSubtotal * Number(promo.discountPct)) / 100;
        if (filter.maxDiscountAmt) {
          candidate = Math.min(candidate, Number(filter.maxDiscountAmt));
        }
        if (candidate > promoDiscountInr) {
          promoDiscountInr = candidate;
          appliedPromotionName = promo.name;
        }
      }
    }

    // Never stack coupon + promotion (pick single best valid discount)
    const discountSource: 'COUPON' | 'PROMOTION' | null =
      couponDiscountInr === 0 && promoDiscountInr === 0
        ? null
        : promoDiscountInr > couponDiscountInr
        ? 'PROMOTION'
        : 'COUPON';
    const discountInr =
      discountSource === 'PROMOTION' ? promoDiscountInr : couponDiscountInr;
    if (discountSource !== 'PROMOTION') {
      appliedPromotionName = null;
    }

    const taxableInr = Math.max(0, subtotalInr - discountInr);
    const discountAmount = Number(
      Math.min(subtotal, Number((discountInr * rate).toFixed(2))).toFixed(2),
    );
    const taxableCurrency = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));
    const taxRatePct = ctx.taxRatePct ?? 18;
    const taxMode = ctx.taxMode === 'TAX_INCLUSIVE' ? 'TAX_INCLUSIVE' : 'TAX_EXCLUSIVE';
    const taxInr =
      taxMode === 'TAX_INCLUSIVE'
        ? Number(((taxableInr * taxRatePct) / (100 + taxRatePct)).toFixed(2))
        : Number(((taxableInr * taxRatePct) / 100).toFixed(2));
    const taxAmount =
      taxMode === 'TAX_INCLUSIVE'
        ? Number(((taxableCurrency * taxRatePct) / (100 + taxRatePct)).toFixed(2))
        : Number(((taxableCurrency * taxRatePct) / 100).toFixed(2));

    // Shipping calculation based on ShippingZone & ShippingRate
    const shippingInr = await this.estimateShippingInr(
      countryCode,
      items.reduce((w: number, i: any) => w + i.weightGrams * i.quantity, 0),
      taxableInr,
    );

    const dutyRate = Number(ctx.activeCountry?.estimatedDutyRate || 0);
    const dutyInr =
      countryCode === 'IN'
        ? 0
        : Number(((taxableInr * dutyRate) / 100).toFixed(2));

    const totalInr =
      taxMode === 'TAX_INCLUSIVE'
        ? Number((taxableInr + shippingInr + dutyInr).toFixed(2))
        : Number((taxableInr + taxInr + shippingInr + dutyInr).toFixed(2));
    const shippingAmount = Number((shippingInr * rate).toFixed(2));
    const dutyEstimateAmount = Number((dutyInr * rate).toFixed(2));
    const totalAmount =
      taxMode === 'TAX_INCLUSIVE'
        ? Number((taxableCurrency + shippingAmount + dutyEstimateAmount).toFixed(2))
        : Number((taxableCurrency + taxAmount + shippingAmount + dutyEstimateAmount).toFixed(2));

    return {
      id: cart.id,
      guestToken: cart.guestToken,
      countryCode,
      currencyCode,
      exchangeRate: rate,
      taxMode,
      activePriceListName: priceResolver.activePriceList?.name || null,
      couponCode: cart.couponCode,
      appliedPromotionName,
      discountSource,
      items,
      itemCount: items.reduce((s: number, i: any) => s + i.quantity, 0),
      subtotalInr,
      discountInr,
      taxInr,
      taxRatePct,
      shippingInr,
      dutyInr,
      totalInr,
      subtotal,
      discountAmount,
      taxAmount,
      shippingAmount,
      dutyEstimateAmount,
      totalAmount,
      prepaidOnly: true,
    };
  }

  async estimateShippingInr(
    countryCode: string,
    totalWeightGrams: number,
    subtotalInr: number,
  ): Promise<number> {
    if (subtotalInr <= 0) return 0;
    const zones = await this.prisma.shippingZone.findMany({
      where: { isActive: true },
      include: { rates: { include: { method: true } } },
    });
    const zone = zones.find((z) =>
      Array.isArray(z.countries) && (z.countries as string[]).includes(countryCode),
    );
    const rate = zone?.rates?.[0];
    if (!rate) {
      return countryCode === 'IN' ? (subtotalInr >= 2999 ? 0 : 99) : 1850;
    }
    if (rate.freeAboveAmount && subtotalInr >= Number(rate.freeAboveAmount)) {
      return 0;
    }
    const extraKg = Math.max(0, Math.ceil((totalWeightGrams - 500) / 1000));
    return Number(rate.baseRate) + extraKg * Number(rate.perKgRate);
  }

  async prepareCheckoutSession(params: {
    userId: string;
    countryCode: string;
    currencyCode: string;
  }) {
    const cart = await this.getOrCreateCart({
      userId: params.userId,
      countryCode: params.countryCode,
      currencyCode: params.currencyCode,
    });
    if (cart.items.length === 0) {
      throw new BadRequestException('Shopping cart is empty');
    }

    const checkoutSession = `chk_${crypto.randomUUID()}`;
    const reservation = await this.inventory.reserveForCheckout(
      checkoutSession,
      cart.items.map((i: any) => ({
        productId: i.productId,
        variantId: i.variantId,
        quantity: i.quantity,
      })),
      15,
    );

    const allMethods = await this.prisma.paymentMethod.findMany({
      where: { isActive: true, isPrepaid: true },
      orderBy: { sortOrder: 'asc' },
    });

    const eligibleMethods = allMethods.filter((m) => {
      const countries = (m.supportedCountries as string[]) || [];
      const currencies = (m.supportedCurrencies as string[]) || [];
      return (
        countries.includes(cart.countryCode) &&
        currencies.includes(cart.currencyCode)
      );
    });

    return {
      checkoutSession,
      expiresAt: reservation.expiresAt,
      cart,
      prepaidOnly: true,
      codAllowed: false,
      eligiblePaymentMethods: eligibleMethods,
    };
  }
}
