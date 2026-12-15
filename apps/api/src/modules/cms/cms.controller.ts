import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, slugify } from '@gcp/shared';
import { CmsService } from './cms.service';
import {
  AdminAuthGuard,
  AuthenticatedAdmin,
  CurrentAdmin,
  RequirePermissions,
} from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('CMS, Visual Website Builder & Blog')
@Controller('api/v1')
export class CmsController {
  constructor(
    private readonly cms: CmsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('storefront/bootstrap')
  async bootstrap() {
    const data = await this.cms.getStorefrontBootstrap();
    return { success: true, data };
  }

  @Get('pages/:slug')
  async getPage(@Param('slug') slug: string) {
    const data = await this.cms.getPublishedPage(slug);
    return { success: true, data };
  }

  @Get('blog')
  async listBlog(@Query('category') category?: string) {
    const [posts, categories] = await Promise.all([
      this.prisma.blogPost.findMany({
        where: {
          status: 'PUBLISHED',
          ...(category ? { category: { slug: category } } : {}),
        },
        include: { category: true },
        orderBy: { publishedAt: 'desc' },
      }),
      this.prisma.blogCategory.findMany({
        include: { _count: { select: { posts: true } } },
      }),
    ]);
    return { success: true, data: { posts, categories } };
  }

  @Get('blog/:slug')
  async getBlogPost(@Param('slug') slug: string) {
    const post = await this.prisma.blogPost.findUnique({
      where: { slug },
      include: { category: true },
    });
    return { success: true, data: post };
  }

  // ==================== ADMIN CMS & VISUAL BUILDER ====================

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_VIEW)
  @Get('admin/pages')
  async adminBuilder(@Query('slug') slug = 'home') {
    const data = await this.cms.adminGetPageBuilderData(slug);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_EDIT)
  @Post('admin/pages')
  async adminCreatePage(
    @Body() body: { title: string; slug?: string; pageType?: string; isPublished?: boolean },
  ) {
    const pageSlug = body.slug?.trim() || slugify(body.title);
    const data = await this.prisma.page.create({
      data: {
        title: body.title,
        slug: pageSlug,
        pageType: body.pageType || 'CUSTOM',
        isPublished: body.isPublished ?? true,
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_EDIT)
  @Patch('admin/pages/:slug')
  async adminUpdatePageMeta(
    @Param('slug') slug: string,
    @Body() body: { title?: string; isPublished?: boolean },
  ) {
    const data = await this.prisma.page.update({
      where: { slug },
      data: {
        ...(body.title ? { title: body.title } : {}),
        ...(body.isPublished !== undefined ? { isPublished: body.isPublished } : {}),
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_EDIT)
  @Put('admin/pages/:slug/sections')
  async adminSaveSections(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('slug') slug: string,
    @Body() body: { sections: unknown[]; publish?: boolean },
  ) {
    const canPublish =
      admin.roles.includes('SUPER_ADMIN') ||
      admin.permissions.includes(PERMISSIONS.WEBSITE_PUBLISH);

    if (body.publish && !canPublish) {
      // Save draft AND create an approval request preserving publish workflow!
      const draft = await this.cms.adminSavePageSections(
        admin.adminUserId,
        admin.email,
        slug,
        body.sections,
        false,
      );
      const approval = await this.prisma.approvalRequest.create({
        data: {
          requesterId: admin.adminUserId,
          actionType: 'PUBLISH_SITE',
          resourceId: slug,
          payload: { versionId: draft.version.id, versionNum: draft.version.versionNum },
          status: 'PENDING',
        },
      });
      return { success: true, data: { ...draft, approvalRequested: true, approval } };
    }

    const data = await this.cms.adminSavePageSections(
      admin.adminUserId,
      admin.email,
      slug,
      body.sections,
      Boolean(body.publish),
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_EDIT)
  @Post('admin/reusable-sections')
  async adminSaveReusableSection(
    @Body() body: { name: string; type: string; config: any },
  ) {
    const data = await this.prisma.reusableSection.create({
      data: {
        name: body.name,
        type: body.type,
        config: body.config || {},
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_PUBLISH)
  @Post('admin/pages/:slug/rollback/:versionId')
  async adminRollback(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('slug') slug: string,
    @Param('versionId') versionId: string,
  ) {
    const data = await this.cms.adminRollbackPage(
      admin.adminUserId,
      admin.email,
      slug,
      versionId,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_EDIT)
  @Put('admin/theme')
  async adminUpdateTheme(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() body: any,
  ) {
    const data = await this.cms.adminUpdateTheme(
      admin.adminUserId,
      admin.email,
      body,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_VIEW)
  @Get('admin/navigation')
  async adminNavigation() {
    const data = await this.prisma.navigationMenu.findMany({
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_EDIT)
  @Put('admin/navigation/:location')
  async adminSaveNavigation(
    @Param('location') location: string,
    @Body() body: { items: any[] },
  ) {
    const data = await this.cms.adminUpdateNavigation(location, body.items);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_VIEW)
  @Get('admin/banners')
  async adminBanners() {
    const data = await this.prisma.banner.findMany({ orderBy: { sortOrder: 'asc' } });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_EDIT)
  @Post('admin/banners')
  async adminCreateBanner(@Body() body: any) {
    const data = await this.prisma.banner.create({ data: body });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.WEBSITE_EDIT)
  @Delete('admin/banners/:id')
  async adminDeleteBanner(@Param('id') id: string) {
    await this.prisma.banner.delete({ where: { id } });
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.BLOG_MANAGE)
  @Get('admin/blog')
  async adminBlog() {
    const [posts, categories] = await Promise.all([
      this.prisma.blogPost.findMany({ include: { category: true }, orderBy: { createdAt: 'desc' } }),
      this.prisma.blogCategory.findMany(),
    ]);
    return { success: true, data: { posts, categories } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.BLOG_MANAGE)
  @Post('admin/blog')
  async adminCreateBlog(@Body() body: any) {
    const slug = body.slug || slugify(body.title);
    const data = await this.prisma.blogPost.create({
      data: {
        title: body.title,
        slug,
        excerpt: body.excerpt,
        content: body.content,
        categoryId: body.categoryId || null,
        coverImageUrl: body.coverImageUrl,
        authorName: body.authorName || 'Editorial Team',
        status: body.status || 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.BLOG_MANAGE)
  @Delete('admin/blog/:id')
  async adminDeleteBlog(@Param('id') id: string) {
    await this.prisma.blogPost.delete({ where: { id } });
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.BLOG_MANAGE)
  @Post('admin/blog/categories')
  async adminCreateBlogCategory(@Body() body: { name: string; description?: string }) {
    const data = await this.prisma.blogCategory.create({
      data: {
        name: body.name,
        slug: slugify(body.name),
        description: body.description,
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MEDIA_MANAGE)
  @Get('admin/media')
  async adminMedia() {
    const data = await this.prisma.mediaAsset.findMany({ orderBy: { createdAt: 'desc' } });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.MEDIA_MANAGE)
  @Post('admin/media')
  async adminAddMedia(@Body() body: any) {
    const data = await this.prisma.mediaAsset.create({
      data: {
        filename: body.filename,
        url: body.url,
        mimeType: body.mimeType || 'image/svg+xml',
        sizeBytes: Number(body.sizeBytes || 0),
        altText: body.altText || body.filename,
        folder: body.folder || 'general',
      },
    });
    return { success: true, data };
  }
}
