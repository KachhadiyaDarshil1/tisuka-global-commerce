import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@gcp/shared';
import { SeoService } from './seo.service';
import { AdminAuthGuard, RequirePermissions } from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('SEO Command Centre')
@Controller('api/v1')
export class SeoController {
  constructor(
    private readonly seo: SeoService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('seo/public')
  async publicSeo(
    @Query('entityType') entityType?: string,
    @Query('slug') slug?: string,
  ) {
    const data = await this.seo.getPublicSeoPayload(entityType, slug);
    return { success: true, data };
  }

  @Get('seo/redirects/resolve')
  async resolveRedirect(@Query('path') path = '/') {
    const data = await this.seo.resolveRedirect(path);
    return { success: true, data };
  }

  @Get('seo/robots.txt')
  @Header('Content-Type', 'text/plain')
  async robotsTxt() {
    return this.seo.generateRobotsTxt();
  }

  @Get('seo/sitemap.xml')
  @Header('Content-Type', 'application/xml')
  async sitemapIndex() {
    return this.seo.generateSitemapXml('index');
  }

  @Get('seo/sitemap-:type.xml')
  @Header('Content-Type', 'application/xml')
  async sitemapType(
    @Param('type') type: 'products' | 'categories' | 'brands' | 'blog' | 'pages',
  ) {
    return this.seo.generateSitemapXml(type);
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SEO_VIEW)
  @Get('admin/seo')
  async adminOverview() {
    const data = await this.seo.adminOverview();
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SEO_MANAGE)
  @Put('admin/seo/settings')
  async updateSettings(@Body() body: any) {
    const existing = await this.prisma.seoSetting.findFirst();
    const data = existing
      ? await this.prisma.seoSetting.update({ where: { id: existing.id }, data: body })
      : await this.prisma.seoSetting.create({ data: body });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SEO_MANAGE)
  @Post('admin/seo/redirects')
  async createRedirect(
    @Body() body: { fromPath: string; toPath: string; statusCode?: number },
  ) {
    const data = await this.prisma.redirect.create({
      data: {
        fromPath: body.fromPath,
        toPath: body.toPath,
        statusCode: body.statusCode || 301,
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SEO_MANAGE)
  @Delete('admin/seo/redirects/:id')
  async deleteRedirect(@Param('id') id: string) {
    await this.prisma.redirect.delete({ where: { id } });
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SEO_MANAGE)
  @Post('admin/seo/audit')
  async runAudit() {
    const data = await this.seo.runTechnicalAudit();
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SEO_MANAGE)
  @Put('admin/seo/metadata')
  async upsertMetadata(
    @Body()
    body: {
      entityType: string;
      entityId: string;
      slug: string;
      title: string;
      description: string;
      canonicalUrl?: string;
      noIndex?: boolean;
      noFollow?: boolean;
      ogTitle?: string;
      ogDesc?: string;
      ogImage?: string;
    },
  ) {
    const data = await this.prisma.seoMetadata.upsert({
      where: {
        entityType_entityId: {
          entityType: body.entityType.toUpperCase(),
          entityId: body.entityId,
        },
      },
      update: {
        slug: body.slug,
        title: body.title,
        description: body.description,
        canonicalUrl: body.canonicalUrl,
        noIndex: Boolean(body.noIndex),
        noFollow: Boolean(body.noFollow),
        ogTitle: body.ogTitle,
        ogDesc: body.ogDesc,
        ogImage: body.ogImage,
      },
      create: {
        entityType: body.entityType.toUpperCase(),
        entityId: body.entityId,
        slug: body.slug,
        title: body.title,
        description: body.description,
        canonicalUrl: body.canonicalUrl,
        noIndex: Boolean(body.noIndex),
        noFollow: Boolean(body.noFollow),
        ogTitle: body.ogTitle,
        ogDesc: body.ogDesc,
        ogImage: body.ogImage,
      },
    });

    // Keep entity-level SEO columns synchronized with SEO Command Centre edits
    const et = body.entityType.toUpperCase();
    if (et === 'PRODUCT') {
      await this.prisma.product
        .updateMany({
          where: { OR: [{ id: body.entityId }, { slug: body.slug }] },
          data: {
            seoTitle: body.title,
            seoDescription: body.description,
            ...(body.canonicalUrl !== undefined ? { canonicalUrl: body.canonicalUrl } : {}),
          },
        })
        .catch(() => undefined);
    } else if (et === 'CATEGORY') {
      await this.prisma.category
        .updateMany({
          where: { OR: [{ id: body.entityId }, { slug: body.slug }] },
          data: { seoTitle: body.title, seoDesc: body.description },
        })
        .catch(() => undefined);
    } else if (et === 'BLOG') {
      await this.prisma.blogPost
        .updateMany({
          where: { OR: [{ id: body.entityId }, { slug: body.slug }] },
          data: { seoTitle: body.title, seoDescription: body.description },
        })
        .catch(() => undefined);
    }

    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SEO_MANAGE)
  @Post('admin/seo/hreflang')
  async createHreflang(
    @Body() body: { entityType: string; entityId: string; hreflangCode: string; url: string },
  ) {
    const data = await this.prisma.hreflangEntry.upsert({
      where: {
        entityType_entityId_hreflangCode: {
          entityType: body.entityType.toUpperCase(),
          entityId: body.entityId,
          hreflangCode: body.hreflangCode,
        },
      },
      update: { url: body.url },
      create: {
        entityType: body.entityType.toUpperCase(),
        entityId: body.entityId,
        hreflangCode: body.hreflangCode,
        url: body.url,
      },
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SEO_MANAGE)
  @Delete('admin/seo/hreflang/:id')
  async deleteHreflang(@Param('id') id: string) {
    await this.prisma.hreflangEntry.delete({ where: { id } });
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.SEO_MANAGE)
  @Post('admin/seo/gsc/sync')
  async syncGsc() {
    const data = await this.seo.syncSearchConsoleMetrics();
    return { success: true, data };
  }
}
