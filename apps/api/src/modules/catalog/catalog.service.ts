import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GlobalCommerceService } from '../global-commerce/global-commerce.service';
import { AuditService } from '../../common/audit.service';
import { validateImageUrlInput } from '../../common/media-upload';
import { slugify } from '@gcp/shared';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly globalCommerce: GlobalCommerceService,
    private readonly audit: AuditService,
  ) {}

  async listProducts(query: {
    page?: number;
    limit?: number;
    category?: string;
    brand?: string;
    search?: string;
    minPrice?: number;
    maxPrice?: number;
    rating?: number;
    inStock?: boolean;
    featured?: boolean;
    bestSeller?: boolean;
    newArrival?: boolean;
    trending?: boolean;
    sort?: string;
    country?: string;
    currency?: string;
    color?: string;
    size?: string;
  }) {
    const parseOptNum = (val: unknown, label: string, opts?: { min?: number; max?: number }) => {
      if (val === undefined || val === null || val === '') return undefined;
      const n = Number(val);
      if (!Number.isFinite(n)) {
        throw new BadRequestException(`Invalid numeric parameter: ${label}`);
      }
      if (opts?.min !== undefined && n < opts.min) {
        throw new BadRequestException(`Parameter ${label} must be >= ${opts.min}`);
      }
      if (opts?.max !== undefined && n > opts.max) {
        throw new BadRequestException(`Parameter ${label} must be <= ${opts.max}`);
      }
      return n;
    };

    const pageVal = parseOptNum(query.page, 'page', { min: 1 }) ?? 1;
    const limitVal = parseOptNum(query.limit, 'limit', { min: 1, max: 50 }) ?? 12;
    const page = Math.floor(pageVal);
    const limit = Math.floor(limitVal);
    const minPriceVal = parseOptNum(query.minPrice, 'minPrice', { min: 0 });
    const maxPriceVal = parseOptNum(query.maxPrice, 'maxPrice', { min: 0 });
    const ratingVal = parseOptNum(query.rating, 'rating', { min: 0, max: 5 });
    if (minPriceVal !== undefined && maxPriceVal !== undefined && minPriceVal > maxPriceVal) {
      throw new BadRequestException('minPrice cannot exceed maxPrice');
    }

    const country = (query.country || 'IN').toUpperCase();
    const ctx = await this.globalCommerce.getCommerceContext(country, query.currency);
    const rate = ctx.exchangeRate || 1;
    const currencyCode = ctx.activeCurrency?.code || 'INR';

    const where: any = { status: 'ACTIVE' };
    if (query.featured) where.isFeatured = true;
    if (query.bestSeller) where.isBestSeller = true;
    if (query.newArrival) where.isNewArrival = true;
    if (query.trending) where.isTrending = true;
    if (ratingVal !== undefined) where.ratingAvg = { gte: ratingVal };
    if (minPriceVal !== undefined || maxPriceVal !== undefined) {
      where.basePrice = {};
      if (minPriceVal !== undefined) where.basePrice.gte = minPriceVal / rate;
      if (maxPriceVal !== undefined) where.basePrice.lte = maxPriceVal / rate;
    }
    if (query.brand) {
      where.brand = { slug: query.brand };
    }
    if (query.category) {
      where.categories = {
        some: {
          category: {
            OR: [
              { slug: query.category },
              { parent: { slug: query.category } },
            ],
          },
        },
      };
    }
    if (query.search && query.search.trim().length > 0) {
      const q = query.search.trim();
      const tokens = q.split(/\s+/).filter(Boolean);
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
        { shortDescription: { contains: q, mode: 'insensitive' } },
        { brand: { name: { contains: q, mode: 'insensitive' } } },
        ...tokens.map((t) => ({ name: { contains: t, mode: 'insensitive' } })),
      ];
    }

    let orderBy: any = [{ isFeatured: 'desc' }, { createdAt: 'desc' }];
    switch (query.sort) {
      case 'newest':
        orderBy = [{ createdAt: 'desc' }];
        break;
      case 'price_asc':
        orderBy = [{ basePrice: 'asc' }];
        break;
      case 'price_desc':
        orderBy = [{ basePrice: 'desc' }];
        break;
      case 'rating':
        orderBy = [{ ratingAvg: 'desc' }, { reviewCount: 'desc' }];
        break;
      case 'best_selling':
      case 'popularity':
        orderBy = [{ salesCount: 'desc' }, { isBestSeller: 'desc' }];
        break;
    }

    const needsPostFilter = Boolean(query.inStock || query.color || query.size);
    const rawItems = await this.prisma.product.findMany({
      where,
      orderBy,
      ...(needsPostFilter ? {} : { skip: (page - 1) * limit, take: limit }),
      include: {
        brand: true,
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] },
        variants: { where: { isActive: true } },
        categories: { include: { category: true } },
        inventoryItems: true,
        countryAvailability: { where: { countryCode: country } },
        attributeValues: { include: { attributeValue: { include: { attribute: true } } } },
        bundleParents: {
          include: {
            component: { include: { inventoryItems: true, images: { take: 1 } } },
          },
        },
      },
    });

    if (query.search && query.search.trim().length > 0) {
      await this.prisma.searchQueryLog
        .create({
          data: {
            query: query.search.trim().toLowerCase(),
            resultCount: rawItems.length,
            countryCode: country,
          },
        })
        .catch(() => undefined);
    }

    const filteredItems = rawItems.filter((p) => {
      const ca = p.countryAvailability?.[0];
      if (ca && !ca.isAvailable) return false;
      if (query.color) {
        const hasColor = p.variants.some((v) =>
          String((v.attributes as any)?.color || '')
            .toLowerCase()
            .includes(query.color!.toLowerCase()),
        );
        if (!hasColor) return false;
      }
      if (query.size) {
        const hasSize = p.variants.some((v) =>
          String((v.attributes as any)?.size || '')
            .toLowerCase()
            .includes(query.size!.toLowerCase()),
        );
        if (!hasSize) return false;
      }
      if (query.inStock) {
        const avail = this.computeAvailableStock(p);
        if (avail <= 0) return false;
      }
      return true;
    });

    const total = needsPostFilter
      ? filteredItems.length
      : await this.prisma.product.count({ where });
    const pagedRaw = needsPostFilter
      ? filteredItems.slice((page - 1) * limit, page * limit)
      : filteredItems;
    const priceResolver = await this.globalCommerce.createRegionalPriceResolver({
      productIds: pagedRaw.map((p) => p.id),
      countryCode: country,
      currencyCode,
      exchangeRate: rate,
    });
    const items = pagedRaw.map((p) =>
      this.serializeProductCard(p, rate, currencyCode, priceResolver),
    );

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      currencyCode,
      countryCode: country,
      taxMode: priceResolver.defaultTaxMode,
    };
  }

  private computeAvailableStock(p: any): number {
    if (p.productType === 'BUNDLE' || (p.bundleParents && p.bundleParents.length > 0)) {
      if (!p.bundleParents || p.bundleParents.length === 0) return 0;
      return p.bundleParents.reduce((minBundleStock: number, bp: any) => {
        const compInv = (bp.component?.inventoryItems || []).filter((i: any) =>
          bp.componentVariantId ? i.variantId === bp.componentVariantId : true,
        );
        const compMaxSingleWh = compInv.reduce(
          (m: number, i: any) => Math.max(m, Math.max(0, i.onHand - i.reserved)),
          0,
        );
        const possible = Math.floor(compMaxSingleWh / Math.max(1, bp.quantity));
        return Math.min(minBundleStock, possible);
      }, Infinity);
    }
    return (p.inventoryItems || []).reduce(
      (sum: number, i: any) => sum + Math.max(0, i.onHand - i.reserved),
      0,
    );
  }

  private serializeProductCard(
    p: any,
    rate: number,
    currencyCode: string,
    priceResolver?: Awaited<ReturnType<GlobalCommerceService['createRegionalPriceResolver']>>,
  ) {
    const baseInr = Number(p.basePrice);
    const mrpInr = Number(p.mrp);
    const resolved = priceResolver
      ? priceResolver.resolve({ productId: p.id, baseInr, mrpInr })
      : {
          price: Number((baseInr * rate).toFixed(2)),
          mrp: Number((mrpInr * rate).toFixed(2)),
          priceInr: baseInr,
          mrpInr,
          taxMode: 'TAX_EXCLUSIVE' as const,
          priceSource: 'BASE_CONVERTED' as const,
          priceListId: null,
          priceListName: null,
        };
    const price = resolved.price;
    const mrp = resolved.mrp;
    const discountPercent =
      mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
    const stockAvailable = this.computeAvailableStock(p);

    return {
      id: p.id,
      sku: p.sku,
      name: p.name,
      slug: p.slug,
      shortDescription: p.shortDescription,
      productType: p.productType,
      specifications: p.specifications || {},
      attributes: (p.attributeValues || []).map((av: any) => ({
        id: av.attributeValue?.id,
        groupCode: av.attributeValue?.attribute?.code,
        groupName: av.attributeValue?.attribute?.name,
        categorySlug: av.attributeValue?.attribute?.categorySlug || null,
        inputType: av.attributeValue?.attribute?.inputType,
        value: av.attributeValue?.value,
        label: av.attributeValue?.label,
        swatchHex: av.attributeValue?.swatchHex || null,
      })),
      brand: p.brand
        ? { id: p.brand.id, name: p.brand.name, slug: p.brand.slug }
        : null,
      primaryImage:
        p.images?.find((i: any) => i.isPrimary)?.url ||
        p.images?.[0]?.url ||
        '/images/products/placeholder.svg',
      images: (p.images || []).map((img: any) => ({
        id: img.id,
        url: img.url,
        altText: img.altText,
      })),
      price,
      mrp,
      basePriceInr: resolved.priceInr,
      currencyCode,
      taxMode: resolved.taxMode,
      priceSource: resolved.priceSource,
      priceListName: resolved.priceListName,
      discountPercent,
      ratingAvg: Number(p.ratingAvg),
      reviewCount: p.reviewCount,
      badgeText: p.badgeText,
      inStock: stockAvailable > 0,
      stockAvailable,
      variants: (p.variants || []).map((v: any) => {
        const vResolved = priceResolver
          ? priceResolver.resolve({
              productId: p.id,
              variantId: v.id,
              baseInr: Number(v.price),
              mrpInr: Number(v.mrp),
            })
          : {
              price: Number((Number(v.price) * rate).toFixed(2)),
              mrp: Number((Number(v.mrp) * rate).toFixed(2)),
              priceSource: 'BASE_CONVERTED' as const,
            };
        return {
          id: v.id,
          sku: v.sku,
          title: v.title,
          attributes: v.attributes,
          price: vResolved.price,
          mrp: vResolved.mrp,
          priceSource: vResolved.priceSource,
          isDefault: v.isDefault,
        };
      }),
      categories: (p.categories || []).map((c: any) => ({
        id: c.category.id,
        name: c.category.name,
        slug: c.category.slug,
      })),
    };
  }

  async getProductBySlug(slug: string, country = 'IN', currency?: string) {
    const ctx = await this.globalCommerce.getCommerceContext(country, currency);
    const rate = ctx.exchangeRate || 1;
    const currencyCode = ctx.activeCurrency?.code || 'INR';

    const product = await this.prisma.product.findUnique({
      where: { slug },
      include: {
        brand: true,
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] },
        videos: { orderBy: { sortOrder: 'asc' } },
        variants: { where: { isActive: true } },
        categories: { include: { category: true } },
        inventoryItems: { include: { warehouse: true } },
        reviews: {
          where: { status: 'APPROVED' },
          orderBy: { createdAt: 'desc' },
          include: {
            user: { include: { profile: true } },
            media: { orderBy: { sortOrder: 'asc' } },
          },
        },
        questions: {
          where: { isVisible: true },
          orderBy: { createdAt: 'desc' },
        },
        attributeValues: { include: { attributeValue: { include: { attribute: true } } } },
        bundleParents: {
          include: {
            component: {
              include: {
                images: { orderBy: { sortOrder: 'asc' } },
                inventoryItems: true,
                variants: { where: { isActive: true } },
              },
            },
          },
        },
      },
    });

    if (!product || product.status === 'ARCHIVED') {
      throw new NotFoundException('Product not found');
    }

    const primaryCatId = product.categories?.[0]?.categoryId;
    const relatedRaw = await this.prisma.product.findMany({
      where: {
        id: { not: product.id },
        status: 'ACTIVE',
        ...(primaryCatId
          ? { categories: { some: { categoryId: primaryCatId } } }
          : {}),
      },
      take: 4,
      include: {
        brand: true,
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] },
        variants: { where: { isActive: true } },
        inventoryItems: true,
        categories: { include: { category: true } },
      },
    });

    const allPriceIds = [
      product.id,
      ...product.bundleParents.map((bp) => bp.component.id),
      ...relatedRaw.map((rp) => rp.id),
    ];
    const priceResolver = await this.globalCommerce.createRegionalPriceResolver({
      productIds: allPriceIds,
      countryCode: country.toUpperCase(),
      currencyCode,
      exchangeRate: rate,
    });

    const card = this.serializeProductCard(product, rate, currencyCode, priceResolver);
    const bundleComponents = product.bundleParents.map((bp) => {
      const compResolved = priceResolver.resolve({
        productId: bp.component.id,
        variantId: bp.componentVariantId || null,
        baseInr: Number(bp.component.basePrice),
        mrpInr: Number(bp.component.mrp),
      });
      const compUnitPrice = compResolved.price;
      const compAvail = (bp.component.inventoryItems || [])
        .filter((i: any) => (bp.componentVariantId ? i.variantId === bp.componentVariantId : true))
        .reduce((m: number, i: any) => Math.max(m, Math.max(0, i.onHand - i.reserved)), 0);
      return {
        bundleItemId: bp.id,
        id: bp.component.id,
        name: bp.component.name,
        slug: bp.component.slug,
        sku: bp.component.sku,
        componentVariantId: bp.componentVariantId || null,
        quantity: bp.quantity,
        discountPercent: Number(bp.discountPercent || 0),
        imageUrl: bp.component.images?.[0]?.url || '/images/products/placeholder.svg',
        price: compUnitPrice,
        lineRegularPrice: Number((compUnitPrice * bp.quantity).toFixed(2)),
        availableStock: compAvail,
      };
    });
    const bundleRegularTotal = Number(
      bundleComponents.reduce((s, bc) => s + bc.lineRegularPrice, 0).toFixed(2),
    );
    const bundleSavingsAmount =
      bundleComponents.length > 0 && bundleRegularTotal > card.price
        ? Number((bundleRegularTotal - card.price).toFixed(2))
        : 0;
    const bundleSavingsPercent =
      bundleRegularTotal > 0 && bundleSavingsAmount > 0
        ? Math.round((bundleSavingsAmount / bundleRegularTotal) * 100)
        : 0;

    return {
      ...card,
      description: product.description,
      specifications: product.specifications,
      warrantyText: product.warrantyText,
      returnWindowDays: product.returnWindowDays,
      isReturnable: product.isReturnable,
      weightGrams: product.weightGrams,
      taxRatePct: ctx.taxRatePct,
      seoTitle: product.seoTitle || product.name,
      seoDescription: product.seoDescription || product.shortDescription,
      canonicalUrl: product.canonicalUrl,
      videos: product.videos,
      reviews: product.reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        isVerified: r.isVerified,
        authorName: r.user?.profile?.displayName || r.user?.profile?.firstName || 'Verified Buyer',
        media: (r.media || []).map((m) => ({
          id: m.id,
          type: m.type,
          url: m.url,
          mimeType: m.mimeType,
        })),
        createdAt: r.createdAt,
      })),
      questions: product.questions,
      bundleComponents,
      bundleRegularTotal,
      bundleSavingsAmount,
      bundleSavingsPercent,
      relatedProducts: relatedRaw.map((rp) =>
        this.serializeProductCard(rp, rate, currencyCode, priceResolver),
      ),
    };
  }

  async searchSuggestions(q: string) {
    const query = (q || '').trim();
    const [products, categories, brands, popular] = await Promise.all([
      query.length >= 1
        ? this.prisma.product.findMany({
            where: {
              status: 'ACTIVE',
              OR: [
                { name: { contains: query, mode: 'insensitive' } },
                { sku: { contains: query, mode: 'insensitive' } },
              ],
            },
            take: 6,
            include: { images: { take: 1 } },
          })
        : Promise.resolve([]),
      query.length >= 1
        ? this.prisma.category.findMany({
            where: { isActive: true, name: { contains: query, mode: 'insensitive' } },
            take: 4,
          })
        : Promise.resolve([]),
      query.length >= 1
        ? this.prisma.brand.findMany({
            where: { isActive: true, name: { contains: query, mode: 'insensitive' } },
            take: 4,
          })
        : Promise.resolve([]),
      this.prisma.searchQueryLog.groupBy({
        by: ['query'],
        _count: { query: true },
        orderBy: { _count: { query: 'desc' } },
        take: 6,
      }),
    ]);

    return {
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        imageUrl: p.images?.[0]?.url,
        basePrice: Number(p.basePrice),
      })),
      categories: categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
      brands: brands.map((b) => ({ id: b.id, name: b.name, slug: b.slug })),
      popularSearches: popular.map((p) => p.query),
    };
  }

  async listCategories() {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        children: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        _count: { select: { productRelations: true } },
      },
    });
  }

  async getCategoryBySlug(slug: string) {
    const cat = await this.prisma.category.findUnique({
      where: { slug },
      include: {
        parent: true,
        children: { where: { isActive: true } },
      },
    });
    if (!cat) throw new NotFoundException('Category not found');
    return cat;
  }

  async listBrands() {
    return this.prisma.brand.findMany({
      where: { isActive: true },
      orderBy: [{ isFeatured: 'desc' }, { name: 'asc' }],
      include: { _count: { select: { products: true } } },
    });
  }

  async getBrandBySlug(slug: string) {
    const brand = await this.prisma.brand.findUnique({ where: { slug } });
    if (!brand) throw new NotFoundException('Brand not found');
    return brand;
  }

  async submitReview(
    userId: string,
    input: {
      productId: string;
      rating: number;
      title: string;
      body: string;
      media?: { url: string; type?: string; mimeType?: string }[];
    },
  ) {
    const rating = Math.min(5, Math.max(1, Math.round(input.rating)));
    const purchased = await this.prisma.orderItem.findFirst({
      where: {
        productId: input.productId,
        order: { userId, paymentStatus: 'PAID' },
      },
    });

    const sanitizedMedia = Array.isArray(input.media)
      ? input.media
          .slice(0, 8)
          .map((item, idx) => {
            const url = validateImageUrlInput(item?.url);
            const rawType = (item?.type || '').toUpperCase();
            const isVideo =
              rawType === 'VIDEO' ||
              /\.(mp4|webm|mov)(\?|$)/i.test(url) ||
              (item?.mimeType || '').startsWith('video/');
            return {
              type: isVideo ? 'VIDEO' : 'IMAGE',
              url,
              mimeType: item?.mimeType || null,
              sortOrder: idx,
            };
          })
      : [];

    const review = await this.prisma.productReview.create({
      data: {
        productId: input.productId,
        userId,
        orderId: purchased?.orderId,
        rating,
        title: input.title.trim(),
        body: input.body.trim(),
        isVerified: Boolean(purchased),
        status: 'APPROVED',
        ...(sanitizedMedia.length > 0
          ? {
              media: {
                create: sanitizedMedia,
              },
            }
          : {}),
      },
      include: {
        media: { orderBy: { sortOrder: 'asc' } },
      },
    });

    const stats = await this.prisma.productReview.aggregate({
      where: { productId: input.productId, status: 'APPROVED' },
      _avg: { rating: true },
      _count: { id: true },
    });

    await this.prisma.product.update({
      where: { id: input.productId },
      data: {
        ratingAvg: stats._avg.rating || 0,
        reviewCount: stats._count.id,
      },
    });

    return review;
  }

  async submitQuestion(
    productId: string,
    question: string,
    userId?: string,
  ) {
    return this.prisma.productQuestion.create({
      data: {
        productId,
        userId,
        question: question.trim(),
      },
    });
  }

  // ==================== ADMIN CATALOG CRUD ====================

  async adminListProducts(search?: string) {
    return this.prisma.product.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { sku: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { updatedAt: 'desc' },
      include: {
        brand: true,
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] },
        videos: { orderBy: { sortOrder: 'asc' } },
        variants: true,
        categories: { include: { category: true } },
        inventoryItems: true,
        attributeValues: { include: { attributeValue: { include: { attribute: true } } } },
        bundleParents: {
          include: {
            component: {
              include: { inventoryItems: true, images: { take: 1 } },
            },
          },
        },
      },
    });
  }

  async adminCreateProduct(
    adminId: string,
    actorEmail: string,
    body: {
      sku: string;
      name: string;
      slug?: string;
      productType?: string;
      shortDescription?: string;
      description: string;
      brandId?: string;
      categoryId?: string;
      basePrice: number;
      mrp: number;
      costPrice?: number;
      imageUrl?: string;
      imageAlt?: string;
      stockOnHand?: number;
      status?: string;
      isFeatured?: boolean;
      isBestSeller?: boolean;
      isNewArrival?: boolean;
      badgeText?: string;
      seoTitle?: string;
      seoDescription?: string;
      specifications?: Record<string, any>;
    },
  ) {
    const slug = body.slug?.trim() || slugify(body.name);
    const product = await this.prisma.product.create({
      data: {
        sku: body.sku.trim().toUpperCase(),
        name: body.name.trim(),
        slug,
        productType: (body.productType || 'SIMPLE').trim().toUpperCase(),
        shortDescription: body.shortDescription,
        description: body.description,
        brandId: body.brandId || null,
        status: body.status || 'ACTIVE',
        basePrice: body.basePrice,
        mrp: body.mrp,
        costPrice: body.costPrice,
        isFeatured: Boolean(body.isFeatured),
        isBestSeller: Boolean(body.isBestSeller),
        isNewArrival: Boolean(body.isNewArrival),
        badgeText: body.badgeText,
        seoTitle: body.seoTitle || body.name,
        seoDescription: body.seoDescription || body.shortDescription,
        specifications: body.specifications || {},
      },
    });

    if (body.categoryId) {
      await this.prisma.categoryRelation.create({
        data: { productId: product.id, categoryId: body.categoryId, isPrimary: true },
      });
    }

    if (body.imageUrl) {
      await this.prisma.productImage.create({
        data: {
          productId: product.id,
          url: body.imageUrl,
          altText: body.imageAlt || product.name,
          isPrimary: true,
        },
      });
    }

    const defaultVariant = await this.prisma.productVariant.create({
      data: {
        productId: product.id,
        sku: `${product.sku}-STD`,
        title: 'Standard Edition',
        price: body.basePrice,
        mrp: body.mrp,
        isDefault: true,
      },
    });

    const warehouse = await this.prisma.warehouse.findFirst({ where: { isDefault: true } });
    if (warehouse) {
      await this.prisma.inventoryItem.create({
        data: {
          warehouseId: warehouse.id,
          productId: product.id,
          variantId: defaultVariant.id,
          onHand: Number(body.stockOnHand ?? 25),
          reorderPoint: 5,
        },
      });
    }

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'PRODUCT_CREATE',
      resource: 'products',
      resourceId: product.id,
      afterData: product,
    });

    return product;
  }

  async adminUpdateProduct(
    adminId: string,
    actorEmail: string,
    id: string,
    body: Record<string, any>,
  ) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Product not found');

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        name: body.name ?? existing.name,
        slug: body.slug ?? existing.slug,
        productType: body.productType ? String(body.productType).toUpperCase() : existing.productType,
        shortDescription: body.shortDescription ?? existing.shortDescription,
        description: body.description ?? existing.description,
        basePrice: body.basePrice ?? existing.basePrice,
        mrp: body.mrp ?? existing.mrp,
        status: body.status ?? existing.status,
        brandId: body.brandId !== undefined ? body.brandId : existing.brandId,
        warrantyText: body.warrantyText !== undefined ? body.warrantyText : existing.warrantyText,
        returnWindowDays: body.returnWindowDays !== undefined ? Number(body.returnWindowDays) : existing.returnWindowDays,
        isReturnable: body.isReturnable !== undefined ? Boolean(body.isReturnable) : existing.isReturnable,
        taxClass: body.taxClass ?? existing.taxClass,
        weightGrams: body.weightGrams !== undefined ? Number(body.weightGrams) : existing.weightGrams,
        canonicalUrl: body.canonicalUrl !== undefined ? body.canonicalUrl : existing.canonicalUrl,
        includeInSitemap: body.includeInSitemap !== undefined ? Boolean(body.includeInSitemap) : existing.includeInSitemap,
        isFeatured: body.isFeatured ?? existing.isFeatured,
        isBestSeller: body.isBestSeller ?? existing.isBestSeller,
        isNewArrival: body.isNewArrival ?? existing.isNewArrival,
        isTrending: body.isTrending ?? existing.isTrending,
        badgeText: body.badgeText !== undefined ? body.badgeText : existing.badgeText,
        seoTitle: body.seoTitle ?? existing.seoTitle,
        seoDescription: body.seoDescription ?? existing.seoDescription,
        specifications: body.specifications ?? existing.specifications,
      },
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'PRODUCT_UPDATE',
      resource: 'products',
      resourceId: id,
      beforeData: existing,
      afterData: updated,
    });

    if (
      Number(existing.basePrice) !== Number(updated.basePrice) ||
      Number(existing.mrp) !== Number(updated.mrp)
    ) {
      await this.audit.log({
        adminUserId: adminId,
        actorEmail,
        action: 'BASE_PRICE_UPDATED',
        resource: 'regional_pricing',
        resourceId: id,
        beforeData: {
          productSku: existing.sku,
          basePrice: Number(existing.basePrice),
          mrp: Number(existing.mrp),
        },
        afterData: {
          productSku: updated.sku,
          basePrice: Number(updated.basePrice),
          mrp: Number(updated.mrp),
          currencyCode: 'INR',
        },
      });
    }

    return updated;
  }

  async adminDeleteProduct(adminId: string, actorEmail: string, id: string) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Product not found');

    const archived = await this.prisma.product.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'PRODUCT_ARCHIVE',
      resource: 'products',
      resourceId: id,
      beforeData: existing,
    });

    return archived;
  }

  async adminUpsertCategory(body: {
    id?: string;
    name: string;
    slug?: string;
    parentId?: string | null;
    description?: string;
    imageUrl?: string;
    isFeatured?: boolean;
    seoTitle?: string;
    seoDesc?: string;
  }) {
    const slug = body.slug?.trim() || slugify(body.name);
    if (body.id) {
      return this.prisma.category.update({
        where: { id: body.id },
        data: {
          name: body.name,
          slug,
          parentId: body.parentId,
          description: body.description,
          imageUrl: body.imageUrl,
          isFeatured: body.isFeatured ?? false,
          seoTitle: body.seoTitle,
          seoDesc: body.seoDesc,
        },
      });
    }
    return this.prisma.category.create({
      data: {
        name: body.name,
        slug,
        parentId: body.parentId || null,
        description: body.description,
        imageUrl: body.imageUrl,
        isFeatured: body.isFeatured ?? false,
        seoTitle: body.seoTitle || body.name,
        seoDesc: body.seoDesc || body.description,
      },
    });
  }

  async adminUpsertBrand(body: {
    id?: string;
    name: string;
    slug?: string;
    description?: string;
    logoUrl?: string;
    countryCode?: string;
    isFeatured?: boolean;
  }) {
    const slug = body.slug?.trim() || slugify(body.name);
    if (body.id) {
      return this.prisma.brand.update({
        where: { id: body.id },
        data: {
          name: body.name,
          slug,
          description: body.description,
          logoUrl: body.logoUrl,
          countryCode: body.countryCode,
          isFeatured: body.isFeatured ?? false,
        },
      });
    }
    return this.prisma.brand.create({
      data: {
        name: body.name,
        slug,
        description: body.description,
        logoUrl: body.logoUrl,
        countryCode: body.countryCode || 'IN',
        isFeatured: body.isFeatured ?? false,
      },
    });
  }

  // ==================== BUNDLES & STRUCTURED ATTRIBUTES ====================

  async listAttributeGroups(categorySlug?: string) {
    return this.prisma.productAttribute.findMany({
      where: categorySlug
        ? { OR: [{ categorySlug }, { categorySlug: null }] }
        : undefined,
      include: { values: { orderBy: { label: 'asc' } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async adminUpsertAttributeGroup(
    adminId: string,
    actorEmail: string,
    body: {
      code: string;
      name: string;
      inputType?: string;
      categorySlug?: string | null;
      sortOrder?: number;
      values?: Array<{ value: string; label: string; swatchHex?: string | null }>;
    },
  ) {
    const code = (body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!code || !body.name?.trim()) {
      throw new BadRequestException('Attribute code and name are required');
    }
    const attr = await this.prisma.productAttribute.upsert({
      where: { code },
      update: {
        name: body.name.trim(),
        inputType: (body.inputType || 'SELECT').toUpperCase(),
        categorySlug: body.categorySlug?.trim() || null,
        sortOrder: Number(body.sortOrder ?? 0),
      },
      create: {
        code,
        name: body.name.trim(),
        inputType: (body.inputType || 'SELECT').toUpperCase(),
        categorySlug: body.categorySlug?.trim() || null,
        sortOrder: Number(body.sortOrder ?? 0),
      },
    });

    if (Array.isArray(body.values)) {
      for (const v of body.values) {
        if (!v.value?.trim() || !v.label?.trim()) continue;
        const cleanVal = v.value.trim().toLowerCase();
        await this.prisma.attributeValue.upsert({
          where: { attributeId_value: { attributeId: attr.id, value: cleanVal } },
          update: { label: v.label.trim(), swatchHex: v.swatchHex?.trim() || null },
          create: {
            attributeId: attr.id,
            value: cleanVal,
            label: v.label.trim(),
            swatchHex: v.swatchHex?.trim() || null,
          },
        });
      }
    }

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'ATTRIBUTE_GROUP_SAVED',
      resource: 'product_attributes',
      resourceId: attr.id,
      afterData: { code: attr.code, categorySlug: attr.categorySlug },
    });

    return this.prisma.productAttribute.findUnique({
      where: { id: attr.id },
      include: { values: true },
    });
  }

  async adminDeleteAttributeGroup(adminId: string, actorEmail: string, id: string) {
    const existing = await this.prisma.productAttribute.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Attribute group not found');
    await this.prisma.productAttribute.delete({ where: { id } });
    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'ATTRIBUTE_GROUP_DELETED',
      resource: 'product_attributes',
      resourceId: id,
      beforeData: { code: existing.code },
    });
    return { deleted: true };
  }

  async adminSetProductAttributesAndSpecs(
    adminId: string,
    actorEmail: string,
    productId: string,
    body: { attributeValueIds?: string[]; specifications?: Record<string, any> },
  ) {
    const existing = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!existing) throw new NotFoundException('Product not found');

    await this.prisma.$transaction(async (tx) => {
      if (Array.isArray(body.attributeValueIds)) {
        await tx.productAttributeValue.deleteMany({ where: { productId } });
        if (body.attributeValueIds.length > 0) {
          await tx.productAttributeValue.createMany({
            data: body.attributeValueIds.map((attributeValueId) => ({
              productId,
              attributeValueId,
            })),
          });
        }
      }
      if (body.specifications !== undefined) {
        await tx.product.update({
          where: { id: productId },
          data: { specifications: body.specifications },
        });
      }
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'PRODUCT_ATTRIBUTES_UPDATED',
      resource: 'products',
      resourceId: productId,
      afterData: {
        attributeCount: body.attributeValueIds?.length,
        specKeys: Object.keys(body.specifications || {}),
      },
    });

    return this.prisma.product.findUnique({
      where: { id: productId },
      include: {
        attributeValues: { include: { attributeValue: { include: { attribute: true } } } },
      },
    });
  }

  async adminSetProductBundle(
    adminId: string,
    actorEmail: string,
    bundleProductId: string,
    body: {
      items: Array<{
        componentId: string;
        componentVariantId?: string | null;
        quantity: number;
        discountPercent?: number;
      }>;
      autoCalculatePrice?: boolean;
    },
  ) {
    const bundleProd = await this.prisma.product.findUnique({
      where: { id: bundleProductId },
    });
    if (!bundleProd) throw new NotFoundException('Bundle product not found');
    const items = body.items || [];
    if (items.length === 0) {
      throw new BadRequestException('A product bundle must include at least one component');
    }

    let calcBaseInr = 0;
    let calcMrpInr = 0;
    const componentRows: Array<{
      componentId: string;
      componentVariantId: string | null;
      quantity: number;
      discountPercent: number;
    }> = [];

    for (const it of items) {
      if (it.componentId === bundleProductId) {
        throw new BadRequestException('A bundle cannot include itself as a component');
      }
      const qty = Math.max(1, Math.round(Number(it.quantity || 1)));
      const discPct = Math.min(90, Math.max(0, Number(it.discountPercent || 0)));
      const comp = await this.prisma.product.findUnique({
        where: { id: it.componentId },
        include: { variants: true },
      });
      if (!comp) throw new NotFoundException(`Component product ${it.componentId} not found`);
      if (comp.productType === 'BUNDLE') {
        throw new BadRequestException('Nested bundles are not supported');
      }
      const compVar = it.componentVariantId
        ? comp.variants.find((v) => v.id === it.componentVariantId)
        : null;
      const unitBase = compVar ? Number(compVar.price) : Number(comp.basePrice);
      const unitMrp = compVar ? Number(compVar.mrp) : Number(comp.mrp);
      calcMrpInr += unitMrp * qty;
      calcBaseInr += unitBase * qty * (1 - discPct / 100);
      componentRows.push({
        componentId: it.componentId,
        componentVariantId: compVar?.id || null,
        quantity: qty,
        discountPercent: discPct,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.productBundleItem.deleteMany({ where: { bundleProductId } });
      await tx.productBundleItem.createMany({
        data: componentRows.map((c) => ({
          bundleProductId,
          componentId: c.componentId,
          componentVariantId: c.componentVariantId,
          quantity: c.quantity,
          discountPercent: c.discountPercent,
        })),
      });
      await tx.product.update({
        where: { id: bundleProductId },
        data: {
          productType: 'BUNDLE',
          ...(body.autoCalculatePrice
            ? {
                basePrice: Number(calcBaseInr.toFixed(2)),
                mrp: Number(calcMrpInr.toFixed(2)),
              }
            : {}),
        },
      });
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'PRODUCT_BUNDLE_UPDATED',
      resource: 'products',
      resourceId: bundleProductId,
      afterData: {
        components: componentRows,
        autoCalculatedPrice: body.autoCalculatePrice ? Number(calcBaseInr.toFixed(2)) : null,
      },
    });

    return this.prisma.product.findUnique({
      where: { id: bundleProductId },
      include: {
        bundleParents: {
          include: { component: { include: { inventoryItems: true, images: { take: 1 } } } },
        },
      },
    });
  }
}
