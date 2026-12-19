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
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@gcp/shared';
import { CatalogService } from './catalog.service';
import {
  AdminAuthGuard,
  AuthenticatedAdmin,
  AuthenticatedCustomer,
  CurrentAdmin,
  CurrentCustomer,
  CustomerAuthGuard,
  OptionalCustomerAuthGuard,
  RequirePermissions,
} from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';
import {
  UploadedImageFile,
  validateImageUrlInput,
  validateUploadedImage,
  validateUploadedReviewMedia,
} from '../../common/media-upload';

@ApiTags('Catalog & Search')
@Controller('api/v1')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('products')
  async listProducts(@Query() query: Record<string, string>) {
    const data = await this.catalog.listProducts({
      page: query.page ? Number(query.page) : 1,
      limit: query.limit ? Number(query.limit) : 12,
      category: query.category,
      brand: query.brand,
      search: query.search || query.q,
      minPrice: query.minPrice ? Number(query.minPrice) : undefined,
      maxPrice: query.maxPrice ? Number(query.maxPrice) : undefined,
      rating: query.rating ? Number(query.rating) : undefined,
      inStock: query.inStock === 'true',
      featured: query.featured === 'true',
      bestSeller: query.bestSeller === 'true',
      newArrival: query.newArrival === 'true',
      trending: query.trending === 'true',
      sort: query.sort,
      country: query.country,
      currency: query.currency,
      color: query.color,
      size: query.size,
    });
    return { success: true, data };
  }

  @Get('products/:slug')
  async getProduct(
    @Param('slug') slug: string,
    @Query('country') country?: string,
    @Query('currency') currency?: string,
  ) {
    const data = await this.catalog.getProductBySlug(slug, country, currency);
    return { success: true, data };
  }

  @Get('search')
  async search(@Query() query: Record<string, string>) {
    const data = await this.catalog.listProducts({
      category: query.category || undefined,
      brand: query.brand || undefined,
      search: query.q || query.search || undefined,
      minPrice: query.minPrice ? Number(query.minPrice) : undefined,
      maxPrice: query.maxPrice ? Number(query.maxPrice) : undefined,
      rating: query.rating ? Number(query.rating) : undefined,
      inStock: query.inStock === 'true',
      sort: query.sort || undefined,
      country: query.country || undefined,
      currency: query.currency || undefined,
      color: query.color || undefined,
      size: query.size || undefined,
      page: query.page ? Number(query.page) : 1,
      limit: query.limit ? Number(query.limit) : 12,
    });
    return {
      success: true,
      data: {
        ...data,
        searchEngine: 'postgresql',
      },
    };
  }

  @Get('search/suggestions')
  async suggestions(@Query('q') q = '') {
    const data = await this.catalog.searchSuggestions(q);
    return { success: true, data };
  }

  @Get('categories')
  async categories() {
    const data = await this.catalog.listCategories();
    return { success: true, data };
  }

  @Get('categories/:slug')
  async categoryDetail(@Param('slug') slug: string) {
    const data = await this.catalog.getCategoryBySlug(slug);
    return { success: true, data };
  }

  @Get('brands')
  async brands() {
    const data = await this.catalog.listBrands();
    return { success: true, data };
  }

  @Get('brands/:slug')
  async brandDetail(@Param('slug') slug: string) {
    const data = await this.catalog.getBrandBySlug(slug);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('reviews/media/upload')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }),
  )
  async uploadReviewMedia(@UploadedFile() file: UploadedImageFile) {
    const validated = validateUploadedReviewMedia(file);
    const createdMedia = await this.prisma.mediaAsset.create({
      data: {
        filename: validated.safeFilename,
        url: 'pending',
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        altText: validated.safeFilename,
        folder: 'reviews',
        dataBytes: Uint8Array.from(validated.buffer),
      },
    });
    const publicUrl = `/api/v1/media/asset/${createdMedia.id}/${validated.safeFilename}`;
    await this.prisma.mediaAsset.update({
      where: { id: createdMedia.id },
      data: { url: publicUrl },
    });
    return {
      success: true,
      data: {
        id: createdMedia.id,
        url: publicUrl,
        type: validated.mediaType,
        mimeType: validated.mimeType,
        filename: validated.safeFilename,
      },
    };
  }

  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('reviews')
  async createReview(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body()
    body: {
      productId: string;
      rating: number;
      title: string;
      body: string;
      media?: { url: string; type?: string; mimeType?: string }[];
    },
  ) {
    const data = await this.catalog.submitReview(customer.userId, body);
    return { success: true, data };
  }

  @UseGuards(OptionalCustomerAuthGuard)
  @Post('products/:id/questions')
  async createQuestion(
    @Param('id') id: string,
    @Body() body: { question: string },
    @CurrentCustomer() customer?: AuthenticatedCustomer,
  ) {
    const data = await this.catalog.submitQuestion(
      id,
      body.question,
      customer?.userId,
    );
    return { success: true, data };
  }

  // ==================== ADMIN ENDPOINTS ====================

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_VIEW)
  @Get('admin/products')
  async adminListProducts(@Query('search') search?: string) {
    const data = await this.catalog.adminListProducts(search);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_CREATE)
  @Post('admin/products')
  async adminCreateProduct(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() body: any,
  ) {
    const data = await this.catalog.adminCreateProduct(
      admin.adminUserId,
      admin.email,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Put('admin/products/:id')
  async adminUpdateProduct(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const data = await this.catalog.adminUpdateProduct(
      admin.adminUserId,
      admin.email,
      id,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_DELETE)
  @Delete('admin/products/:id')
  async adminDeleteProduct(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.catalog.adminDeleteProduct(
      admin.adminUserId,
      admin.email,
      id,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @Get('admin/categories')
  async adminCategories() {
    const data = await this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { parent: true, _count: { select: { productRelations: true } } },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @Post('admin/categories')
  async adminUpsertCategory(@Body() body: any) {
    const data = await this.catalog.adminUpsertCategory(body);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.BRANDS_MANAGE)
  @Get('admin/brands')
  async adminBrands() {
    const data = await this.prisma.brand.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.BRANDS_MANAGE)
  @Post('admin/brands')
  async adminUpsertBrand(@Body() body: any) {
    const data = await this.catalog.adminUpsertBrand(body);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.REVIEWS_MODERATE)
  @Get('admin/reviews')
  async adminReviews() {
    const data = await this.prisma.productReview.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        product: { select: { id: true, name: true, slug: true } },
        user: { select: { id: true, email: true } },
        media: { orderBy: { sortOrder: 'asc' } },
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.REVIEWS_MODERATE)
  @Patch('admin/reviews/:id')
  async adminModerateReview(
    @Param('id') id: string,
    @Body() body: { status: 'APPROVED' | 'REJECTED' },
  ) {
    const data = await this.prisma.productReview.update({
      where: { id },
      data: { status: body.status },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.REVIEWS_MODERATE)
  @Get('admin/questions')
  async adminQuestions() {
    const data = await this.prisma.productQuestion.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        product: { select: { id: true, name: true, slug: true } },
        user: { select: { email: true } },
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.REVIEWS_MODERATE)
  @Patch('admin/questions/:id')
  async adminAnswerQuestion(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { answer?: string; isVisible?: boolean },
  ) {
    const data = await this.prisma.productQuestion.update({
      where: { id },
      data: {
        ...(body.answer !== undefined
          ? { answer: body.answer, answeredBy: admin.email, answeredAt: new Date() }
          : {}),
        ...(body.isVisible !== undefined ? { isVisible: body.isVisible } : {}),
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @Delete('admin/categories/:id')
  async adminDeleteCategory(@Param('id') id: string) {
    const data = await this.prisma.category.update({
      where: { id },
      data: { isActive: false },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.BRANDS_MANAGE)
  @Delete('admin/brands/:id')
  async adminDeleteBrand(@Param('id') id: string) {
    const data = await this.prisma.brand.update({
      where: { id },
      data: { isActive: false },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Post('admin/products/:id/variants')
  async adminAddVariant(
    @Param('id') productId: string,
    @Body() body: { sku: string; title: string; price: number; mrp: number; attributes?: any },
  ) {
    const data = await this.prisma.productVariant.create({
      data: {
        productId,
        sku: body.sku.trim().toUpperCase(),
        title: body.title.trim(),
        price: body.price,
        mrp: body.mrp,
        attributes: body.attributes || {},
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Delete('admin/products/variants/:variantId')
  async adminDeleteVariant(@Param('variantId') variantId: string) {
    await this.prisma.productVariant.delete({ where: { id: variantId } });
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Post('admin/products/:id/images')
  async adminAddImage(
    @Param('id') productId: string,
    @Body() body: { url: string; altText?: string; isPrimary?: boolean },
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { images: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    const cleanUrl = validateImageUrlInput(body.url);
    const hasOnlyPlaceholder =
      product.images.length === 0 ||
      (product.images.length === 1 && product.images[0].url.includes('placeholder.svg'));
    const makePrimary = Boolean(body.isPrimary) || hasOnlyPlaceholder;

    if (makePrimary && product.images.length > 0) {
      await this.prisma.productImage.updateMany({
        where: { productId },
        data: { isPrimary: false },
      });
    }

    const data = await this.prisma.productImage.create({
      data: {
        productId,
        url: cleanUrl,
        altText: body.altText?.trim() || product.name,
        sortOrder: makePrimary ? 0 : product.images.length,
        isPrimary: makePrimary,
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Post('admin/products/:id/images/upload')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 4 * 1024 * 1024 } }),
  )
  async adminUploadProductImage(
    @Param('id') productId: string,
    @UploadedFile() file: UploadedImageFile,
    @Body() body: { altText?: string; isPrimary?: string | boolean },
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { images: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    const validated = validateUploadedImage(file);
    const createdMedia = await this.prisma.mediaAsset.create({
      data: {
        filename: validated.safeFilename,
        url: 'pending',
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        altText: body?.altText?.trim() || product.name,
        folder: 'products',
        dataBytes: Uint8Array.from(validated.buffer),
      },
    });
    const publicUrl = `/api/v1/media/asset/${createdMedia.id}/${validated.safeFilename}`;
    await this.prisma.mediaAsset.update({
      where: { id: createdMedia.id },
      data: { url: publicUrl },
    });

    const hasOnlyPlaceholder =
      product.images.length === 0 ||
      (product.images.length === 1 && product.images[0].url.includes('placeholder.svg'));
    const makePrimary =
      body?.isPrimary === true ||
      body?.isPrimary === 'true' ||
      hasOnlyPlaceholder;

    if (makePrimary && product.images.length > 0) {
      await this.prisma.productImage.updateMany({
        where: { productId },
        data: { isPrimary: false },
      });
    }

    const image = await this.prisma.productImage.create({
      data: {
        productId,
        url: publicUrl,
        altText: body?.altText?.trim() || product.name,
        sortOrder: makePrimary ? 0 : product.images.length,
        isPrimary: makePrimary,
      },
    });
    return { success: true, data: image };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Patch('admin/products/images/:imageId/primary')
  async adminSetPrimaryImage(@Param('imageId') imageId: string) {
    const target = await this.prisma.productImage.findUnique({ where: { id: imageId } });
    if (!target) {
      throw new NotFoundException('Product image not found');
    }
    await this.prisma.$transaction([
      this.prisma.productImage.updateMany({
        where: { productId: target.productId },
        data: { isPrimary: false },
      }),
      this.prisma.productImage.update({
        where: { id: imageId },
        data: { isPrimary: true, sortOrder: 0 },
      }),
    ]);
    return { success: true, data: { updated: true } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Delete('admin/products/images/:imageId')
  async adminDeleteImage(@Param('imageId') imageId: string) {
    await this.prisma.productImage.delete({ where: { id: imageId } });
    return { success: true, data: { deleted: true } };
  }

  @Get('attributes')
  async publicAttributes(@Query('category') category?: string) {
    const data = await this.catalog.listAttributeGroups(category);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_VIEW)
  @Get('admin/attributes')
  async adminAttributes(@Query('category') category?: string) {
    const data = await this.catalog.listAttributeGroups(category);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Post('admin/attributes')
  async adminUpsertAttribute(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body()
    body: {
      code: string;
      name: string;
      inputType?: string;
      categorySlug?: string | null;
      sortOrder?: number;
      values?: Array<{ value: string; label: string; swatchHex?: string | null }>;
    },
  ) {
    const data = await this.catalog.adminUpsertAttributeGroup(
      admin.adminUserId,
      admin.email,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Delete('admin/attributes/:id')
  async adminDeleteAttribute(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.catalog.adminDeleteAttributeGroup(
      admin.adminUserId,
      admin.email,
      id,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Put('admin/products/:id/attributes')
  async adminUpdateProductAttributes(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') productId: string,
    @Body() body: { attributeValueIds?: string[]; specifications?: Record<string, any> },
  ) {
    const data = await this.catalog.adminSetProductAttributesAndSpecs(
      admin.adminUserId,
      admin.email,
      productId,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Post('admin/products/:id/bundles')
  async adminSetProductBundle(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') productId: string,
    @Body()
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
    const data = await this.catalog.adminSetProductBundle(
      admin.adminUserId,
      admin.email,
      productId,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Delete('admin/products/bundles/:bundleItemId')
  async adminRemoveBundleItem(@Param('bundleItemId') bundleItemId: string) {
    await this.prisma.productBundleItem.delete({ where: { id: bundleItemId } });
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Post('admin/products/:id/videos')
  async adminAddVideo(
    @Param('id') productId: string,
    @Body() body: { url: string; title?: string; thumbnailUrl?: string; sortOrder?: number },
  ) {
    const url = (body.url || '').trim();
    if (!url || (!url.startsWith('/') && !/^https?:\/\//i.test(url))) {
      throw new BadRequestException('Valid video URL or internal media path is required');
    }
    const data = await this.prisma.productVideo.create({
      data: {
        productId,
        url,
        title: body.title?.trim() || null,
        thumbnailUrl: body.thumbnailUrl?.trim() || null,
        sortOrder: Number(body.sortOrder ?? 0),
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Delete('admin/products/videos/:videoId')
  async adminDeleteVideo(@Param('videoId') videoId: string) {
    await this.prisma.productVideo.delete({ where: { id: videoId } });
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Patch('admin/products/variants/:variantId')
  async adminUpdateVariant(
    @Param('variantId') variantId: string,
    @Body()
    body: {
      title?: string;
      price?: number;
      mrp?: number;
      weightGrams?: number;
      attributes?: Record<string, string>;
      isActive?: boolean;
    },
  ) {
    const existing = await this.prisma.productVariant.findUnique({ where: { id: variantId } });
    if (!existing) throw new NotFoundException('Variant not found');
    const data = await this.prisma.productVariant.update({
      where: { id: variantId },
      data: {
        ...(body.title ? { title: body.title.trim() } : {}),
        ...(body.price !== undefined ? { price: Number(body.price) } : {}),
        ...(body.mrp !== undefined ? { mrp: Number(body.mrp) } : {}),
        ...(body.weightGrams !== undefined ? { weightGrams: Number(body.weightGrams) } : {}),
        ...(body.attributes !== undefined ? { attributes: body.attributes } : {}),
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.PRODUCTS_EDIT)
  @Put('admin/products/:id/country-availability')
  async adminSetCountryAvailability(
    @Param('id') productId: string,
    @Body() body: { countryCode: string; isAvailable: boolean },
  ) {
    const cc = body.countryCode.toUpperCase();
    const data = await this.prisma.countryProductAvailability.upsert({
      where: { productId_countryCode: { productId, countryCode: cc } },
      update: { isAvailable: body.isAvailable },
      create: { productId, countryCode: cc, isAvailable: body.isAvailable },
    });
    return { success: true, data };
  }
}
