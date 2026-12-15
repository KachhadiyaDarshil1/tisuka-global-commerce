'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';

export function SeoCommandCentreModule() {
  const [data, setData] = useState<any>(null);
  const [settings, setSettings] = useState<any>({});
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [metaForm, setMetaForm] = useState({
    entityType: 'PAGE',
    entityId: 'home',
    slug: 'home',
    title: '',
    description: '',
    canonicalUrl: '',
    ogTitle: '',
    ogDesc: '',
    ogImage: '',
    noIndex: false,
    noFollow: false,
  });
  const [hrefForm, setHrefForm] = useState({ entityType: 'PAGE', entityId: 'home', hreflangCode: 'en-US', url: 'https://aureliaglobal.com/us' });
  const [auditRunning, setAuditRunning] = useState(false);
  const [gscSyncing, setGscSyncing] = useState(false);
  const [gscStatus, setGscStatus] = useState<string>('');
  const [msg, setMsg] = useState('');

  const selectEntityForMeta = (entityType: string, entityId: string, dOverride?: any) => {
    const src = dOverride || data;
    const existing = (src?.metadataList || []).find(
      (m: any) => m.entityType === entityType && (m.entityId === entityId || m.slug === entityId),
    );
    let fallbackSlug = entityId;
    let fallbackTitle = '';
    let fallbackDesc = '';

    if (entityType === 'PRODUCT') {
      const p = (src?.entities?.products || []).find((x: any) => x.id === entityId || x.slug === entityId);
      if (p) {
        fallbackSlug = p.slug;
        fallbackTitle = p.seoTitle || p.name || '';
        fallbackDesc = p.seoDescription || '';
      }
    } else if (entityType === 'CATEGORY') {
      const c = (src?.entities?.categories || []).find((x: any) => x.id === entityId || x.slug === entityId);
      if (c) {
        fallbackSlug = c.slug;
        fallbackTitle = c.seoTitle || c.name || '';
        fallbackDesc = c.seoDesc || '';
      }
    } else if (entityType === 'BLOG') {
      const b = (src?.entities?.blogPosts || []).find((x: any) => x.id === entityId || x.slug === entityId);
      if (b) {
        fallbackSlug = b.slug;
        fallbackTitle = b.seoTitle || b.title || '';
        fallbackDesc = b.seoDescription || '';
      }
    } else if (entityType === 'PAGE') {
      const pg = (src?.entities?.pages || []).find((x: any) => x.id === entityId || x.slug === entityId);
      if (pg) {
        fallbackSlug = pg.slug;
        fallbackTitle = pg.title || '';
      }
    }

    setMetaForm({
      entityType,
      entityId,
      slug: existing?.slug || fallbackSlug,
      title: existing?.title || fallbackTitle,
      description: existing?.description || fallbackDesc,
      canonicalUrl: existing?.canonicalUrl || '',
      ogTitle: existing?.ogTitle || '',
      ogDesc: existing?.ogDesc || '',
      ogImage: existing?.ogImage || '',
      noIndex: Boolean(existing?.noIndex),
      noFollow: Boolean(existing?.noFollow),
    });
  };

  const load = () => {
    apiRequest('/admin/seo', { isAdmin: true })
      .then((d) => {
        setData(d);
        setSettings(d.settings || {});
      })
      .catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}

      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/admin/seo/settings', {
              method: 'PUT',
              isAdmin: true,
              body: JSON.stringify({
                siteTitle: settings.siteTitle,
                titleTemplate: settings.titleTemplate,
                defaultDescription: settings.defaultDescription,
                canonicalDomain: settings.canonicalDomain,
                robotsTxt: settings.robotsTxt,
                googleVerification: settings.googleVerification,
                bingVerification: settings.bingVerification,
                defaultOgImage: settings.defaultOgImage,
                breadcrumbsEnabled: settings.breadcrumbsEnabled !== false,
              }),
            });
            setMsg('Global SEO settings saved');
            load();
          }}
          className="min-w-0 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3 text-xs"
        >
          <h2 className="font-bold text-sm text-slate-900">Global SEO, Verification & Robots.txt</h2>
          <input placeholder="Website Title" value={settings.siteTitle || ''} onChange={(e) => setSettings({ ...settings, siteTitle: e.target.value })} className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
          <input placeholder="Title Template (%s | Tisuka)" value={settings.titleTemplate || ''} onChange={(e) => setSettings({ ...settings, titleTemplate: e.target.value })} className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
          <input placeholder="Canonical Domain" value={settings.canonicalDomain || ''} onChange={(e) => setSettings({ ...settings, canonicalDomain: e.target.value })} className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input placeholder="Google Verification" value={settings.googleVerification || ''} onChange={(e) => setSettings({ ...settings, googleVerification: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Bing Verification" value={settings.bingVerification || ''} onChange={(e) => setSettings({ ...settings, bingVerification: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <input placeholder="Default Open Graph Image URL" value={settings.defaultOgImage || ''} onChange={(e) => setSettings({ ...settings, defaultOgImage: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <label className="flex items-center gap-2"><input type="checkbox" checked={settings.breadcrumbsEnabled !== false} onChange={(e) => setSettings({ ...settings, breadcrumbsEnabled: e.target.checked })} /> Enable Breadcrumb Schema</label>
          <textarea rows={2} placeholder="Default Meta Description" value={settings.defaultDescription || ''} onChange={(e) => setSettings({ ...settings, defaultDescription: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <textarea rows={4} placeholder="robots.txt" value={settings.robotsTxt || ''} onChange={(e) => setSettings({ ...settings, robotsTxt: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
          <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Save Global SEO Settings</button>
        </form>

        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3 text-xs">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h2 className="font-bold text-sm text-slate-900">Technical SEO Audit Engine</h2>
              <button
                type="button"
                disabled={auditRunning}
                onClick={async () => {
                  setAuditRunning(true);
                  await apiRequest('/admin/seo/audit', { method: 'POST', isAdmin: true });
                  setAuditRunning(false);
                  setMsg('Technical SEO Audit completed from live catalog');
                  load();
                }}
                className="rounded-lg bg-amber-600 px-3.5 py-1.5 font-semibold text-white"
              >
                {auditRunning ? 'Auditing...' : 'Run Live Audit'}
              </button>
            </div>
            {data?.audits?.[0] ? (
              <div className="space-y-2">
                <p className="font-semibold">
                  Latest Score: <span className="text-lg text-emerald-700">{data.audits[0].score}/100</span> • Checked {data.audits[0].totalChecked} entities • {data.audits[0].issuesCount} issues
                </p>
                {(data.audits[0].findings || []).slice(0, 6).map((f: any, i: number) => (
                  <p key={i} className="rounded bg-stone-50 p-2">
                    <strong>[{f.severity}] {f.entity}:</strong> {f.issue}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-slate-500">Click "Run Live Audit" to inspect products, categories, alt text, and redirect chains.</p>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
            <h2 className="font-bold text-sm text-slate-900">301 / 302 Redirects & Sitemaps</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/admin/seo/redirects', {
                  method: 'POST',
                  isAdmin: true,
                  body: JSON.stringify({ fromPath, toPath, statusCode: 301 }),
                });
                setFromPath('');
                setToPath('');
                load();
              }}
              className="flex flex-wrap sm:flex-nowrap gap-2"
            >
              <input required placeholder="/old-slug" value={fromPath} onChange={(e) => setFromPath(e.target.value)} className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-1.5" />
              <input required placeholder="/new-slug" value={toPath} onChange={(e) => setToPath(e.target.value)} className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-1.5" />
              <button className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white shrink-0">Add 301</button>
            </form>
            {(data?.redirects || []).map((r: any) => (
              <div key={r.id} className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="font-mono break-all min-w-0">{r.fromPath} → {r.toPath} ({r.statusCode})</span>
                <button type="button" onClick={async () => { await apiRequest(`/admin/seo/redirects/${r.id}`, { method: 'DELETE', isAdmin: true }); load(); }} className="text-rose-600 shrink-0">Delete</button>
              </div>
            ))}
            <div className="pt-2 flex flex-wrap gap-2">
              {['/sitemap.xml', '/sitemap-pages.xml', '/sitemap-products.xml', '/sitemap-categories.xml', '/sitemap-brands.xml', '/sitemap-blog.xml', '/robots.txt'].map((u) => (
                <a key={u} href={u} target="_blank" className="rounded bg-slate-100 px-2.5 py-1 font-mono text-amber-800 hover:underline">{u}</a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Entity SEO Metadata & Hreflang */}
      <div className="grid lg:grid-cols-2 gap-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/admin/seo/metadata', {
              method: 'PUT',
              isAdmin: true,
              body: JSON.stringify(metaForm),
            });
            setMsg('Page / Entity SEO metadata saved & synced to live storefront');
            load();
          }}
          className="min-w-0 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3"
        >
          <h2 className="font-bold text-sm text-slate-900">Page & Entity SEO Metadata + SERP Preview</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={metaForm.entityType}
              onChange={(e) => {
                const nextType = e.target.value;
                const firstList =
                  nextType === 'PRODUCT'
                    ? data?.entities?.products
                    : nextType === 'CATEGORY'
                      ? data?.entities?.categories
                      : nextType === 'BLOG'
                        ? data?.entities?.blogPosts
                        : data?.entities?.pages;
                const firstId = firstList?.[0]?.slug || 'home';
                selectEntityForMeta(nextType, firstId);
              }}
              className="rounded-lg border border-slate-300 px-2 py-2"
            >
              {['PAGE', 'PRODUCT', 'CATEGORY', 'BLOG', 'BRAND'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            {(() => {
              const options =
                metaForm.entityType === 'PRODUCT'
                  ? (data?.entities?.products || []).map((p: any) => ({ value: p.slug, label: `${p.name} (/products/${p.slug})` }))
                  : metaForm.entityType === 'CATEGORY'
                    ? (data?.entities?.categories || []).map((c: any) => ({ value: c.slug, label: `${c.name} (/categories/${c.slug})` }))
                    : metaForm.entityType === 'BLOG'
                      ? (data?.entities?.blogPosts || []).map((b: any) => ({ value: b.slug, label: `${b.title} (/blog/${b.slug})` }))
                      : metaForm.entityType === 'PAGE'
                        ? [
                            ...(data?.entities?.pages || []).map((pg: any) => ({ value: pg.slug, label: `${pg.title || pg.slug} (/${pg.slug === 'home' ? '' : pg.slug})` })),
                            { value: 'products', label: 'All Products (/products)' },
                            { value: 'categories', label: 'Categories Directory (/categories)' },
                            { value: 'brands', label: 'Brands Directory (/brands)' },
                            { value: 'blog', label: 'Journal Home (/blog)' },
                            { value: 'about', label: 'About Us (/about)' },
                            { value: 'faq', label: 'FAQ (/faq)' },
                            { value: 'contact', label: 'Contact Us (/contact)' },
                          ]
                        : [];
              return options.length > 0 ? (
                <select
                  value={metaForm.entityId}
                  onChange={(e) => selectEntityForMeta(metaForm.entityType, e.target.value)}
                  className="sm:col-span-2 w-full min-w-0 rounded-lg border border-slate-300 px-2 py-2"
                >
                  {options.map((opt: any) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  placeholder="Entity ID / Slug"
                  value={metaForm.entityId}
                  onChange={(e) => setMetaForm({ ...metaForm, entityId: e.target.value, slug: e.target.value })}
                  className="sm:col-span-2 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2"
                />
              );
            })()}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input required placeholder="Slug / Handle" value={metaForm.slug} onChange={(e) => setMetaForm({ ...metaForm, slug: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Canonical Override URL (optional)" value={metaForm.canonicalUrl} onChange={(e) => setMetaForm({ ...metaForm, canonicalUrl: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <input required placeholder="SEO Meta Title (max 60 chars ideal)" value={metaForm.title} onChange={(e) => setMetaForm({ ...metaForm, title: e.target.value })} className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
          <textarea rows={2} required placeholder="SEO Meta Description (120-160 chars ideal)" value={metaForm.description} onChange={(e) => setMetaForm({ ...metaForm, description: e.target.value })} className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input placeholder="Open Graph Title (optional)" value={metaForm.ogTitle} onChange={(e) => setMetaForm({ ...metaForm, ogTitle: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Open Graph Image URL (optional)" value={metaForm.ogImage} onChange={(e) => setMetaForm({ ...metaForm, ogImage: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Live Google SERP Preview</p>
            <p className="text-[11px] text-emerald-700 truncate">
              {(settings.canonicalDomain || 'https://aureliaglobal.com').replace(/\/$/, '')}/
              {metaForm.entityType === 'PRODUCT' ? `products/${metaForm.slug}` : metaForm.entityType === 'CATEGORY' ? `categories/${metaForm.slug}` : metaForm.entityType === 'BLOG' ? `blog/${metaForm.slug}` : metaForm.slug === 'home' ? '' : metaForm.slug}
            </p>
            <p className="text-sm font-medium text-blue-700 truncate">{metaForm.title || settings.siteTitle || 'Tisuka'}</p>
            <p className="text-xs text-slate-600 line-clamp-2">{metaForm.description || settings.defaultDescription || 'Configure meta description to preview snippet.'}</p>
          </div>
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={metaForm.noIndex} onChange={(e) => setMetaForm({ ...metaForm, noIndex: e.target.checked })} /> noindex</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={metaForm.noFollow} onChange={(e) => setMetaForm({ ...metaForm, noFollow: e.target.checked })} /> nofollow</label>
            </div>
            <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Save Entity SEO</button>
          </div>
        </form>

        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
            <h2 className="font-bold text-sm text-slate-900">International Hreflang Rules ({data?.hreflangs?.length || 0})</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/admin/seo/hreflang', {
                  method: 'POST',
                  isAdmin: true,
                  body: JSON.stringify(hrefForm),
                });
                setMsg('Hreflang entry saved');
                load();
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2"
            >
              <select value={hrefForm.entityType} onChange={(e) => setHrefForm({ ...hrefForm, entityType: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-2 py-1.5">
                {['PAGE', 'PRODUCT', 'CATEGORY', 'BLOG'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <input required placeholder="Slug (e.g. home)" value={hrefForm.entityId} onChange={(e) => setHrefForm({ ...hrefForm, entityId: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-2 py-1.5" />
              <input required placeholder="en-US" value={hrefForm.hreflangCode} onChange={(e) => setHrefForm({ ...hrefForm, hreflangCode: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-2 py-1.5" />
              <input required placeholder="URL" value={hrefForm.url} onChange={(e) => setHrefForm({ ...hrefForm, url: e.target.value })} className="min-w-0 rounded-lg border border-slate-300 px-2 py-1.5" />
              <button className="sm:col-span-4 rounded-lg bg-slate-900 py-1.5 font-semibold text-white">+ Add Hreflang</button>
            </form>
            {(data?.hreflangs || []).map((h: any) => (
              <div key={h.id} className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="font-mono break-all min-w-0">[{h.entityType}:{h.entityId}] {h.hreflangCode} → {h.url}</span>
                <button type="button" onClick={async () => { await apiRequest(`/admin/seo/hreflang/${h.id}`, { method: 'DELETE', isAdmin: true }); load(); }} className="text-rose-600 shrink-0">Delete</button>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-900">Google Search Console & Analytics</h2>
              <button
                type="button"
                disabled={gscSyncing}
                onClick={async () => {
                  setGscSyncing(true);
                  try {
                    const res = await apiRequest('/admin/seo/gsc/sync', { method: 'POST', isAdmin: true });
                    setGscStatus(res.message || `Synced ${res.syncedRows || 0} rows`);
                    load();
                  } catch (err: any) {
                    setGscStatus(err?.message || 'Sync error');
                  } finally {
                    setGscSyncing(false);
                  }
                }}
                className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
              >
                {gscSyncing ? 'Syncing...' : 'Sync GSC Metrics'}
              </button>
            </div>
            {gscStatus && <p className="rounded bg-amber-50 border border-amber-200 p-2 text-amber-900">{gscStatus}</p>}
            {(data?.searchMetrics || []).length === 0 ? (
              <p className="text-slate-500">
                No fabricated metrics shown. Connect verified Google Search Console & GA4 credentials in{' '}
                <Link href="/admin/integrations" className="text-amber-700 font-semibold hover:underline">
                  Integration Centre
                </Link>{' '}
                to populate live impressions, clicks, CTR, and average position.
              </p>
            ) : (
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {data.searchMetrics.map((m: any) => (
                  <div key={m.id} className="flex justify-between py-1 border-b border-slate-100 font-mono text-[11px]">
                    <span className="truncate max-w-[180px]">{m.query || m.pagePath}</span>
                    <span>{m.clicks} clicks • {m.impressions} imp • pos {Number(m.avgPosition).toFixed(1)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WebsiteManagementModule({ mode = 'website' }: { mode?: 'website' | 'content' }) {
  const [menus, setMenus] = useState<any[]>([]);
  const [banners, setBanners] = useState<any[]>([]);
  const [pages, setPages] = useState<any[]>([]);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerLink, setBannerLink] = useState('/products');
  const [pageTitle, setPageTitle] = useState('');
  const [pageSlug, setPageSlug] = useState('');
  const [newNavItem, setNewNavItem] = useState<Record<string, { label: string; url: string }>>({});
  const [msg, setMsg] = useState('');

  const load = () => {
    Promise.all([
      apiRequest('/admin/navigation', { isAdmin: true }),
      apiRequest('/admin/banners', { isAdmin: true }),
      apiRequest('/admin/pages?slug=home', { isAdmin: true }),
    ])
      .then(([m, b, p]) => {
        setMenus(m || []);
        setBanners(b || []);
        setPages(p?.allPages || []);
      })
      .catch(() => undefined);
  };
  useEffect(load, []);

  if (mode === 'content') {
    return (
      <div className="space-y-6">
        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/admin/pages', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({ title: pageTitle, slug: pageSlug || undefined }),
            });
            setPageTitle('');
            setPageSlug('');
            setMsg('CMS page created');
            load();
          }}
          className="rounded-2xl bg-white border border-slate-200 p-4 flex gap-3 text-xs"
        >
          <input required placeholder="New Page Title (e.g. Summer Lookbook)" value={pageTitle} onChange={(e) => setPageTitle(e.target.value)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2" />
          <input placeholder="URL Slug (optional)" value={pageSlug} onChange={(e) => setPageSlug(e.target.value)} className="w-48 rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">+ Create Page</button>
        </form>

        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
          {pages.map((pg) => (
            <div key={pg.id} className="p-4 flex justify-between items-center text-xs">
              <div>
                <p className="font-semibold text-slate-900">{pg.title} <span className="font-mono text-slate-400">/{pg.slug === 'home' ? '' : pg.slug}</span></p>
                <p className="text-slate-500">Type: {pg.pageType} • {pg.isPublished ? 'Published' : 'Unpublished'}</p>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/admin/pages/${pg.slug}`, {
                      method: 'PATCH',
                      isAdmin: true,
                      body: JSON.stringify({ isPublished: !pg.isPublished }),
                    });
                    load();
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1 font-semibold"
                >
                  {pg.isPublished ? 'Unpublish' : 'Publish'}
                </button>
                <Link href="/admin/builder" className="rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white">
                  Edit in Builder
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
        <h2 className="font-bold text-sm">Promotional Banners</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/admin/banners', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({ placement: 'TOP_BAR', title: bannerTitle, ctaLink: bannerLink }),
            });
            setBannerTitle('');
            load();
          }}
          className="flex gap-2"
        >
          <input required placeholder="Banner Title" value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2" />
          <input placeholder="Target URL" value={bannerLink} onChange={(e) => setBannerLink(e.target.value)} className="w-40 rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">+ Add Banner</button>
        </form>
        {banners.map((b) => (
          <div key={b.id} className="flex justify-between py-2 border-b border-slate-100">
            <span>[{b.placement}] {b.title}</span>
            <button type="button" onClick={async () => { await apiRequest(`/admin/banners/${b.id}`, { method: 'DELETE', isAdmin: true }); load(); }} className="text-rose-600">Remove</button>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 text-xs">
        <h2 className="font-bold text-sm">Header & Footer Navigation Menus (Live Editable)</h2>
        {menus.map((m) => {
          const draft = newNavItem[m.location] || { label: '', url: '' };
          return (
            <div key={m.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
              <p className="font-semibold text-slate-900">{m.title} ({m.location})</p>
              <div className="flex flex-wrap gap-2">
                {(m.items || []).map((it: any, idx: number) => (
                  <span key={it.id} className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1">
                    {it.label} → {it.url}
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = m.items.filter((_: any, i: number) => i !== idx);
                        await apiRequest(`/admin/navigation/${m.location}`, {
                          method: 'PUT',
                          isAdmin: true,
                          body: JSON.stringify({ items: updated }),
                        });
                        setMsg(`Updated ${m.location} menu`);
                        load();
                      }}
                      className="text-rose-600 font-bold"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  placeholder="Link Label"
                  value={draft.label}
                  onChange={(e) => setNewNavItem({ ...newNavItem, [m.location]: { ...draft, label: e.target.value } })}
                  className="rounded-lg border border-slate-300 px-3 py-1.5"
                />
                <input
                  placeholder="URL (e.g. /products)"
                  value={draft.url}
                  onChange={(e) => setNewNavItem({ ...newNavItem, [m.location]: { ...draft, url: e.target.value } })}
                  className="rounded-lg border border-slate-300 px-3 py-1.5"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!draft.label.trim() || !draft.url.trim()) return;
                    const updated = [...(m.items || []), { label: draft.label.trim(), url: draft.url.trim(), isActive: true }];
                    await apiRequest(`/admin/navigation/${m.location}`, {
                      method: 'PUT',
                      isAdmin: true,
                      body: JSON.stringify({ items: updated }),
                    });
                    setNewNavItem({ ...newNavItem, [m.location]: { label: '', url: '' } });
                    setMsg(`Added link to ${m.location}`);
                    load();
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
                >
                  + Add Link
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BlogMediaAdminModule({ mode }: { mode: 'blog' | 'media' }) {
  const [blogData, setBlogData] = useState<any>({ posts: [], categories: [] });
  const [media, setMedia] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [filename, setFilename] = useState('');
  const [url, setUrl] = useState('');

  const load = () => {
    apiRequest('/admin/blog', { isAdmin: true }).then(setBlogData).catch(() => undefined);
    apiRequest('/admin/media', { isAdmin: true }).then(setMedia).catch(() => undefined);
  };
  useEffect(load, []);

  if (mode === 'media') {
    return (
      <div className="space-y-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/admin/media', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({ filename, url }),
            });
            setFilename('');
            setUrl('');
            load();
          }}
          className="rounded-2xl bg-white border border-slate-200 p-4 flex gap-3 text-xs"
        >
          <input required placeholder="Filename" value={filename} onChange={(e) => setFilename(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input required placeholder="Asset URL (CDN / /images/...)" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">+ Register Asset</button>
        </form>
        <div className="grid sm:grid-cols-4 gap-4">
          {media.map((m) => (
            <div key={m.id} className="rounded-xl bg-white border border-slate-200 p-3 text-xs space-y-2">
              <img src={m.url} alt={m.altText || m.filename} className="h-28 w-full object-cover rounded" />
              <p className="font-semibold truncate">{m.filename}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/blog/categories', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify({ name: newCatName }),
          });
          setNewCatName('');
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 flex gap-2 text-xs"
      >
        <input required placeholder="New Blog Category Name" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg border border-slate-300 px-4 py-2 font-semibold">+ Add Blog Category</button>
      </form>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/blog', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify({ title, excerpt, content, categoryId: categoryId || null }),
          });
          setTitle('');
          setExcerpt('');
          setContent('');
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs"
      >
        <h2 className="font-bold text-sm">Publish Journal Article</h2>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
          <option value="">Select Blog Category</option>
          {blogData.categories.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input required placeholder="Article Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Short Excerpt" value={excerpt} onChange={(e) => setExcerpt(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <textarea required rows={4} placeholder="Full Article Content" value={content} onChange={(e) => setContent(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Publish Article</button>
      </form>
      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        {blogData.posts.map((p: any) => (
          <div key={p.id} className="p-4 text-xs flex justify-between items-center">
            <span className="font-semibold">{p.title}</span>
            <div className="flex gap-3">
              <span className="text-emerald-700 font-semibold">{p.status}</span>
              <button type="button" onClick={async () => { await apiRequest(`/admin/blog/${p.id}`, { method: 'DELETE', isAdmin: true }); load(); }} className="text-rose-600">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
