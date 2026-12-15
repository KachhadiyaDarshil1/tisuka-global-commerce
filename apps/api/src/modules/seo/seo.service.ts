import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptoService } from '../../common/crypto.service';

@Injectable()
export class SeoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  private escapeXml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  async getGlobalSettings() {
    const setting = await this.prisma.seoSetting.findFirst();
    return (
      setting || {
        siteTitle: 'Tisuka — Crafted For Modern Kitchen',
        titleTemplate: '%s | Tisuka',
        defaultDescription: 'Enterprise Global Ecommerce',
        canonicalDomain: 'https://aureliaglobal.com',
        robotsTxt: 'User-agent: *\nAllow: /\n',
        googleVerification: null,
        bingVerification: null,
        defaultOgImage: null,
        organizationSchema: {},
        breadcrumbsEnabled: true,
      }
    );
  }

  async getPublicSeoPayload(entityType?: string, slug?: string) {
    const et = entityType?.toUpperCase();
    const entityMeta =
      et && slug
        ? await this.prisma.seoMetadata.findFirst({
            where: {
              entityType: et,
              OR: [{ slug }, { entityId: slug }],
            },
          })
        : null;

    const [global, hreflangs, analyticsIntegrations] = await Promise.all([
      this.getGlobalSettings(),
      et && slug
        ? this.prisma.hreflangEntry.findMany({
            where: {
              entityType: et,
              OR: [
                { entityId: slug },
                ...(entityMeta?.entityId ? [{ entityId: entityMeta.entityId }] : []),
              ],
            },
          })
        : Promise.resolve([]),
      this.prisma.integration.findMany({
        where: {
          code: { in: ['GA4', 'META_PIXEL', 'GOOGLE_ADS'] },
          isEnabled: true,
        },
        include: { credentials: true },
      }),
    ]);

    const tracking: Record<string, string | null> = {
      ga4MeasurementId: null,
      metaPixelId: null,
      googleAdsId: null,
    };

    for (const integ of analyticsIntegrations) {
      if (integ.credentials.length === 0) continue;
      const rawKey = this.crypto.decryptSecret(integ.credentials[0].encryptedVal);
      if (integ.code === 'GA4') tracking.ga4MeasurementId = rawKey;
      if (integ.code === 'META_PIXEL') tracking.metaPixelId = rawKey;
      if (integ.code === 'GOOGLE_ADS') tracking.googleAdsId = rawKey;
    }

    return { global, entityMeta, hreflangs, tracking };
  }

  async resolveRedirect(path: string) {
    const clean = path.split('?')[0] || '/';
    const redirect = await this.prisma.redirect.findFirst({
      where: { fromPath: clean, isActive: true },
    });
    if (!redirect) return { match: false };

    await this.prisma.redirect
      .update({
        where: { id: redirect.id },
        data: { hitCount: { increment: 1 } },
      })
      .catch(() => undefined);

    return {
      match: true,
      fromPath: redirect.fromPath,
      toPath: redirect.toPath,
      statusCode: redirect.statusCode,
    };
  }

  async generateRobotsTxt(): Promise<string> {
    const setting = await this.getGlobalSettings();
    return setting.robotsTxt;
  }

  async generateSitemapXml(
    type: 'index' | 'products' | 'categories' | 'brands' | 'blog' | 'pages',
  ): Promise<string> {
    const setting = await this.getGlobalSettings();
    const base = (setting.canonicalDomain || 'https://aureliaglobal.com').replace(
      /\/$/,
      '',
    );

    if (type === 'index') {
      return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `  <sitemap><loc>${this.escapeXml(base)}/sitemap-pages.xml</loc></sitemap>`,
        `  <sitemap><loc>${this.escapeXml(base)}/sitemap-products.xml</loc></sitemap>`,
        `  <sitemap><loc>${this.escapeXml(base)}/sitemap-categories.xml</loc></sitemap>`,
        `  <sitemap><loc>${this.escapeXml(base)}/sitemap-brands.xml</loc></sitemap>`,
        `  <sitemap><loc>${this.escapeXml(base)}/sitemap-blog.xml</loc></sitemap>`,
        '</sitemapindex>',
      ].join('\n');
    }

    const hreflangs = await this.prisma.hreflangEntry.findMany();
    const hrefMap = new Map<string, Array<{ code: string; url: string }>>();
    for (const h of hreflangs) {
      const k = `${h.entityType}:${h.entityId}`;
      const list = hrefMap.get(k) || [];
      list.push({ code: h.hreflangCode, url: h.url });
      hrefMap.set(k, list);
    }

    const urls: Array<{ loc: string; lastmod: string; alts?: Array<{ code: string; url: string }> }> = [];

    if (type === 'products') {
      const products = await this.prisma.product.findMany({
        where: { status: 'ACTIVE', includeInSitemap: true },
        select: { slug: true, updatedAt: true },
      });
      for (const p of products) {
        urls.push({
          loc: `${base}/products/${p.slug}`,
          lastmod: p.updatedAt.toISOString(),
          alts: hrefMap.get(`PRODUCT:${p.slug}`),
        });
      }
    } else if (type === 'categories') {
      const cats = await this.prisma.category.findMany({
        where: { isActive: true },
        select: { slug: true, updatedAt: true },
      });
      for (const c of cats) {
        urls.push({
          loc: `${base}/categories/${c.slug}`,
          lastmod: c.updatedAt.toISOString(),
          alts: hrefMap.get(`CATEGORY:${c.slug}`),
        });
      }
    } else if (type === 'brands') {
      const brands = await this.prisma.brand.findMany({
        where: { isActive: true },
        select: { slug: true, updatedAt: true },
      });
      for (const b of brands) {
        urls.push({
          loc: `${base}/brands/${b.slug}`,
          lastmod: b.updatedAt.toISOString(),
        });
      }
    } else if (type === 'blog') {
      const posts = await this.prisma.blogPost.findMany({
        where: { status: 'PUBLISHED' },
        select: { slug: true, updatedAt: true },
      });
      for (const b of posts) {
        urls.push({
          loc: `${base}/blog/${b.slug}`,
          lastmod: b.updatedAt.toISOString(),
          alts: hrefMap.get(`BLOG:${b.slug}`),
        });
      }
    } else if (type === 'pages') {
      const pages = await this.prisma.page.findMany({
        where: { isPublished: true },
        select: { slug: true, updatedAt: true },
      });
      for (const pg of pages) {
        const path = pg.slug === 'home' ? '' : `/${pg.slug}`;
        urls.push({
          loc: `${base}${path}`,
          lastmod: pg.updatedAt.toISOString(),
          alts: hrefMap.get(`PAGE:${pg.slug}`),
        });
      }
    }

    await this.prisma.sitemapJob.create({
      data: {
        sitemapType: type.toUpperCase(),
        urlCount: urls.length,
        status: 'COMPLETED',
      },
    });

    const urlEntries = urls
      .map((u) => {
        const altLines = (u.alts || [])
          .map(
            (a) =>
              `\n    <xhtml:link rel="alternate" hreflang="${this.escapeXml(a.code)}" href="${this.escapeXml(a.url)}" />`,
          )
          .join('');
        return `  <url><loc>${this.escapeXml(u.loc)}</loc><lastmod>${u.lastmod}</lastmod>${altLines}${altLines ? '\n  ' : ''}</url>`;
      })
      .join('\n');

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      urlEntries,
      '</urlset>',
    ].join('\n');
  }

  async syncSearchConsoleMetrics() {
    const gsc = await this.prisma.integration.findUnique({
      where: { code: 'GSC' },
      include: { credentials: true },
    });

    if (!gsc || !gsc.isEnabled || gsc.credentials.length < 2) {
      return {
        connected: false,
        status: 'PENDING_CREDENTIALS',
        message:
          'Google Search Console integration is pending authorized credentials (Property URL & OAuth Access Token) in Integrations Centre. No fabricated search metrics will be generated.',
      };
    }

    const credMap = new Map<string, string>();
    for (const c of gsc.credentials) {
      credMap.set(c.keyName, this.crypto.decryptSecret(c.encryptedVal));
    }

    const siteUrl = credMap.get('apiKey') || '';
    const oauthToken = credMap.get('apiSecret') || '';
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    try {
      const resp = await fetch(
        `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${oauthToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            startDate,
            endDate,
            dimensions: ['page', 'query'],
            rowLimit: 25,
          }),
        },
      );

      if (!resp.ok) {
        const errText = await resp.text();
        await this.prisma.integration.update({
          where: { id: gsc.id },
          data: { status: 'ERROR', lastError: errText.slice(0, 400) },
        });
        return {
          connected: false,
          status: 'ERROR',
          message: `Search Console API returned HTTP ${resp.status}`,
        };
      }

      const json: any = await resp.json();
      const rows = json.rows || [];
      for (const row of rows) {
        await this.prisma.searchConsoleMetric.create({
          data: {
            pageUrl: row.keys?.[0] || siteUrl,
            query: row.keys?.[1] || '',
            impressions: Math.round(row.impressions || 0),
            clicks: Math.round(row.clicks || 0),
            ctr: Number(row.ctr || 0),
            position: Number(row.position || 0),
            source: 'GSC_LIVE',
            metricDate: new Date(),
          },
        });
      }

      return { connected: true, syncedRows: rows.length };
    } catch (err: any) {
      return {
        connected: false,
        status: 'NETWORK_ERROR',
        message: err.message,
      };
    }
  }

  async runTechnicalAudit() {
    const [products, categories, images, redirects, pages] = await Promise.all([
      this.prisma.product.findMany({ where: { status: 'ACTIVE' } }),
      this.prisma.category.findMany({ where: { isActive: true } }),
      this.prisma.productImage.findMany(),
      this.prisma.redirect.findMany({ where: { isActive: true } }),
      this.prisma.page.findMany({ where: { isPublished: true } }),
    ]);

    const findings: Array<{ severity: 'HIGH' | 'MEDIUM' | 'LOW'; entity: string; issue: string }> = [];

    const titleCounts = new Map<string, number>();
    for (const p of products) {
      if (!p.seoTitle || p.seoTitle.trim().length < 10) {
        findings.push({ severity: 'HIGH', entity: `Product: ${p.sku}`, issue: 'Missing or too short SEO title' });
      } else {
        titleCounts.set(p.seoTitle, (titleCounts.get(p.seoTitle) || 0) + 1);
      }
      if (!p.seoDescription || p.seoDescription.trim().length < 30) {
        findings.push({ severity: 'MEDIUM', entity: `Product: ${p.sku}`, issue: 'Missing or short meta description (<30 chars)' });
      }
    }

    for (const [title, count] of titleCounts.entries()) {
      if (count > 1) {
        findings.push({ severity: 'HIGH', entity: `Duplicate Title`, issue: `"${title}" used across ${count} products` });
      }
    }

    for (const c of categories) {
      if (!c.seoTitle || !c.seoDesc) {
        findings.push({ severity: 'MEDIUM', entity: `Category: ${c.slug}`, issue: 'Missing category SEO title or meta description' });
      }
    }

    for (const img of images) {
      if (!img.altText || img.altText.trim().length === 0) {
        findings.push({ severity: 'MEDIUM', entity: `Image: ${img.id}`, issue: 'Missing image alt text' });
      }
    }

    const fromSet = new Set(redirects.map((r) => r.fromPath));
    for (const r of redirects) {
      if (fromSet.has(r.toPath)) {
        findings.push({ severity: 'HIGH', entity: `Redirect: ${r.fromPath}`, issue: `Redirect chain detected pointing to ${r.toPath}` });
      }
    }

    const totalChecked = products.length + categories.length + images.length + redirects.length + pages.length;
    const penalty = findings.reduce((acc, f) => acc + (f.severity === 'HIGH' ? 8 : f.severity === 'MEDIUM' ? 4 : 2), 0);
    const score = Math.max(20, Math.min(100, 100 - penalty));

    return this.prisma.seoAudit.create({
      data: {
        score,
        totalChecked,
        issuesCount: findings.length,
        findings,
      },
    });
  }

  async adminOverview() {
    const [settings, redirects, audits, sitemapJobs, hreflangs, searchMetrics, metadataList, products, categories, pages, blogPosts] =
      await Promise.all([
        this.getGlobalSettings(),
        this.prisma.redirect.findMany({ orderBy: { createdAt: 'desc' } }),
        this.prisma.seoAudit.findMany({ orderBy: { createdAt: 'desc' }, take: 5 }),
        this.prisma.sitemapJob.findMany({ orderBy: { generatedAt: 'desc' }, take: 10 }),
        this.prisma.hreflangEntry.findMany(),
        this.prisma.searchConsoleMetric.findMany({ orderBy: { metricDate: 'desc' }, take: 20 }),
        this.prisma.seoMetadata.findMany({ orderBy: { updatedAt: 'desc' } }),
        this.prisma.product.findMany({ select: { id: true, name: true, slug: true, seoTitle: true, seoDescription: true } }),
        this.prisma.category.findMany({ select: { id: true, name: true, slug: true, seoTitle: true, seoDesc: true } }),
        this.prisma.page.findMany({ select: { id: true, title: true, slug: true } }),
        this.prisma.blogPost.findMany({ select: { id: true, title: true, slug: true, seoTitle: true, seoDescription: true } }),
      ]);
    return {
      settings,
      redirects,
      audits,
      sitemapJobs,
      hreflangs,
      searchMetrics,
      metadataList,
      entities: { products, categories, pages, blogPosts },
    };
  }
}
