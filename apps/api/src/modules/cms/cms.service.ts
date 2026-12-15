import { Injectable, NotFoundException } from '@nestjs/common';
import { SectionConfigSchema, ThemeTokensSchema } from '@gcp/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';
import { AuditService } from '../../common/audit.service';

@Injectable()
export class CmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  async getStorefrontBootstrap() {
    const cached = await this.redis.get('cms:bootstrap');
    if (cached) return JSON.parse(cached);

    const [theme, menus, banners, maintenanceSetting, storeSettings] =
      await Promise.all([
        this.prisma.theme.findFirst({ where: { isActive: true } }),
        this.prisma.navigationMenu.findMany({
          include: {
            items: {
              where: { isActive: true },
              orderBy: { sortOrder: 'asc' },
            },
          },
        }),
        this.prisma.banner.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        }),
        this.prisma.websiteSetting.findUnique({
          where: { key: 'store.maintenance_mode' },
        }),
        this.prisma.websiteSetting.findMany({
          where: { category: { in: ['GENERAL', 'SUPPORT', 'PAYMENT'] } },
        }),
      ]);

    const settingsMap = Object.fromEntries(
      storeSettings.map((s) => [s.key, s.value]),
    );

    const data = {
      theme: theme?.tokens || ThemeTokensSchema.parse({}),
      menus: Object.fromEntries(menus.map((m) => [m.location, m.items])),
      banners,
      maintenanceMode: Boolean(maintenanceSetting?.value),
      settings: settingsMap,
    };

    await this.redis.set('cms:bootstrap', JSON.stringify(data), 60);
    return data;
  }

  async getPublishedPage(slug: string) {
    const page = await this.prisma.page.findUnique({
      where: { slug },
      include: {
        sections: { orderBy: { sortOrder: 'asc' } },
        versions: {
          where: { status: 'PUBLISHED' },
          orderBy: { versionNum: 'desc' },
          take: 1,
        },
      },
    });
    if (!page || !page.isPublished) {
      throw new NotFoundException(`Page "${slug}" not found`);
    }

    const now = new Date();
    const visibleSections = page.sections.filter((s) => {
      if (!s.isVisible) return false;
      if (s.scheduledStartAt && s.scheduledStartAt > now) return false;
      if (s.scheduledEndAt && s.scheduledEndAt < now) return false;
      return true;
    });

    const seo = await this.prisma.seoMetadata.findUnique({
      where: { entityType_entityId: { entityType: 'PAGE', entityId: page.id } },
    });

    return {
      id: page.id,
      slug: page.slug,
      title: page.title,
      pageType: page.pageType,
      sections: visibleSections,
      seo,
    };
  }

  async adminGetPageBuilderData(slug = 'home') {
    const [page, allPages, theme, templates, reusableSections] =
      await Promise.all([
        this.prisma.page.findUnique({
          where: { slug },
          include: {
            sections: { orderBy: { sortOrder: 'asc' } },
            versions: { orderBy: { versionNum: 'desc' }, take: 20 },
          },
        }),
        this.prisma.page.findMany({ orderBy: { title: 'asc' } }),
        this.prisma.theme.findFirst({ where: { isActive: true } }),
        this.prisma.pageTemplate.findMany(),
        this.prisma.reusableSection.findMany(),
      ]);

    if (!page) throw new NotFoundException('Page not found');
    return { page, allPages, theme, templates, reusableSections };
  }

  async adminSavePageSections(
    adminId: string,
    actorEmail: string,
    slug: string,
    sectionsInput: unknown[],
    publish = false,
  ) {
    const page = await this.prisma.page.findUnique({
      where: { slug },
      include: { versions: { orderBy: { versionNum: 'desc' }, take: 1 } },
    });
    if (!page) throw new NotFoundException('Page not found');

    // Strictly validate against safe schema-driven block definitions
    const validated = sectionsInput.map((raw, idx) => {
      const parsed = SectionConfigSchema.parse(raw);
      return { ...parsed, sortOrder: idx };
    });

    const nextVersionNum = (page.versions[0]?.versionNum || 0) + 1;

    const version = await this.prisma.pageVersion.create({
      data: {
        pageId: page.id,
        versionNum: nextVersionNum,
        status: publish ? 'PUBLISHED' : 'DRAFT',
        publishedAt: publish ? new Date() : null,
        sections: validated as any,
        createdBy: adminId,
      },
    });

    if (publish) {
      await this.prisma.$transaction([
        this.prisma.pageSection.deleteMany({ where: { pageId: page.id } }),
        this.prisma.pageSection.createMany({
          data: validated.map((s) => ({
            pageId: page.id,
            type: s.type,
            title: s.title || '',
            subtitle: s.subtitle || '',
            isVisible: s.isVisible,
            sortOrder: s.sortOrder,
            backgroundColor: s.backgroundColor,
            textColor: s.textColor,
            settings: s.settings as any,
            scheduledStartAt: s.scheduledStartAt ? new Date(s.scheduledStartAt) : null,
            scheduledEndAt: s.scheduledEndAt ? new Date(s.scheduledEndAt) : null,
          })),
        }),
      ]);
      await this.redis.del('cms:bootstrap');
    }

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: publish ? 'PAGE_PUBLISH' : 'PAGE_DRAFT_SAVE',
      resource: 'pages',
      resourceId: page.id,
      afterData: { versionNum: nextVersionNum, sectionCount: validated.length },
    });

    return { version, published: publish };
  }

  async adminRollbackPage(
    adminId: string,
    actorEmail: string,
    slug: string,
    versionId: string,
  ) {
    const page = await this.prisma.page.findUnique({ where: { slug } });
    if (!page) throw new NotFoundException('Page not found');
    const ver = await this.prisma.pageVersion.findFirst({
      where: { id: versionId, pageId: page.id },
    });
    if (!ver) throw new NotFoundException('Version not found');

    const sections = (ver.sections as any[]) || [];
    return this.adminSavePageSections(adminId, actorEmail, slug, sections, true);
  }

  async adminUpdateTheme(adminId: string, actorEmail: string, tokensInput: unknown) {
    const tokens = ThemeTokensSchema.parse(tokensInput);
    const active = await this.prisma.theme.findFirst({ where: { isActive: true } });

    const updated = active
      ? await this.prisma.theme.update({
          where: { id: active.id },
          data: { tokens: tokens as any },
        })
      : await this.prisma.theme.create({
          data: { name: 'Custom Theme', isActive: true, tokens: tokens as any },
        });

    await this.redis.del('cms:bootstrap');
    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'THEME_UPDATE',
      resource: 'themes',
      resourceId: updated.id,
      afterData: tokens,
    });
    return updated;
  }

  async adminUpdateNavigation(
    location: string,
    items: Array<{ label: string; url: string; badge?: string; isActive?: boolean }>,
  ) {
    const menu = await this.prisma.navigationMenu.upsert({
      where: { location },
      update: {},
      create: { location, title: location },
    });

    await this.prisma.$transaction([
      this.prisma.navigationItem.deleteMany({ where: { menuId: menu.id } }),
      this.prisma.navigationItem.createMany({
        data: items.map((it, idx) => ({
          menuId: menu.id,
          label: it.label,
          url: it.url,
          badge: it.badge || null,
          sortOrder: idx,
          isActive: it.isActive ?? true,
        })),
      }),
    ]);

    await this.redis.del('cms:bootstrap');
    return this.prisma.navigationMenu.findUnique({
      where: { id: menu.id },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });
  }
}
