import type { Metadata } from 'next';

const SERVER_API_BASE =
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000/api/v1';

export const DEFAULT_SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'http://127.0.0.1:3000';

export interface PublicSeoGlobal {
  siteTitle?: string | null;
  titleTemplate?: string | null;
  defaultDescription?: string | null;
  canonicalDomain?: string | null;
  defaultOgImage?: string | null;
  googleVerification?: string | null;
  bingVerification?: string | null;
  breadcrumbsEnabled?: boolean;
  organizationSchema?: Record<string, unknown> | null;
}

export interface PublicSeoEntityMeta {
  entityType: string;
  entityId: string;
  slug?: string | null;
  title?: string | null;
  description?: string | null;
  canonicalUrl?: string | null;
  ogTitle?: string | null;
  ogDesc?: string | null;
  ogImage?: string | null;
  noIndex?: boolean;
  noFollow?: boolean;
}

export interface PublicHreflangEntry {
  entityType: string;
  entityId: string;
  hreflangCode: string;
  url: string;
}

export interface PublicSeoPayload {
  global: PublicSeoGlobal | null;
  entityMeta: PublicSeoEntityMeta | null;
  hreflangs: PublicHreflangEntry[];
  tracking: {
    ga4MeasurementId: string | null;
    metaPixelId: string | null;
    googleAdsId: string | null;
  };
}

export async function fetchServerApiJson<T>(path: string): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${SERVER_API_BASE}${path}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: T } & T;
    return (json?.data ?? json) as T;
  } catch {
    return null;
  }
}

export async function fetchSeoPayload(
  entityType?: string,
  slug?: string,
): Promise<PublicSeoPayload | null> {
  const params = new URLSearchParams();
  if (entityType) params.set('entityType', entityType);
  if (slug) params.set('slug', slug);
  const query = params.toString();
  return fetchServerApiJson<PublicSeoPayload>(`/seo/public${query ? `?${query}` : ''}`);
}

export function resolveSiteOrigin(globalSeo?: PublicSeoGlobal | null): string {
  const raw = globalSeo?.canonicalDomain?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, '');
}

export function buildAbsoluteUrl(origin: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanOrigin}${cleanPath}`;
}

export function buildMetadataFromSeo(options: {
  seo: PublicSeoPayload | null;
  path: string;
  fallbackTitle: string;
  fallbackDescription: string;
  fallbackImage?: string | null;
  noIndex?: boolean;
  noFollow?: boolean;
  type?: 'website' | 'article';
}): Metadata {
  const { seo, path, fallbackTitle, fallbackDescription, fallbackImage, noIndex, noFollow, type } =
    options;
  const globalSeo = seo?.global;
  const entityMeta = seo?.entityMeta;
  const origin = resolveSiteOrigin(globalSeo);
  const siteName = globalSeo?.siteTitle?.split('—')[0]?.trim() || 'Tisuka';

  const title = entityMeta?.title || fallbackTitle;
  const description = entityMeta?.description || fallbackDescription || globalSeo?.defaultDescription || '';
  const canonical =
    entityMeta?.canonicalUrl && entityMeta.canonicalUrl.trim()
      ? buildAbsoluteUrl(origin, entityMeta.canonicalUrl.trim())
      : buildAbsoluteUrl(origin, path);

  const ogImageUrl = entityMeta?.ogImage || fallbackImage || globalSeo?.defaultOgImage || undefined;
  const languages: Record<string, string> = {};
  for (const h of seo?.hreflangs || []) {
    if (h.hreflangCode && h.url) {
      languages[h.hreflangCode] = buildAbsoluteUrl(origin, h.url);
    }
  }

  const shouldIndex = noIndex !== undefined ? !noIndex : !(entityMeta?.noIndex ?? false);
  const shouldFollow = noFollow !== undefined ? !noFollow : !(entityMeta?.noFollow ?? false);

  return {
    title,
    description,
    alternates: {
      canonical,
      ...(Object.keys(languages).length > 0 ? { languages } : {}),
    },
    robots: {
      index: shouldIndex,
      follow: shouldFollow,
      googleBot: {
        index: shouldIndex,
        follow: shouldFollow,
      },
    },
    openGraph: {
      title: entityMeta?.ogTitle || title,
      description: entityMeta?.ogDesc || description,
      url: canonical,
      siteName,
      type: type || 'website',
      ...(ogImageUrl ? { images: [{ url: ogImageUrl }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: entityMeta?.ogTitle || title,
      description: entityMeta?.ogDesc || description,
      ...(ogImageUrl ? { images: [ogImageUrl] } : {}),
    },
  };
}

export function buildOrganizationSchema(origin: string, globalSeo?: PublicSeoGlobal | null) {
  const siteName = globalSeo?.siteTitle?.split('—')[0]?.trim() || 'Tisuka';
  const orgExtra =
    globalSeo?.organizationSchema && typeof globalSeo.organizationSchema === 'object'
      ? globalSeo.organizationSchema
      : {};
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: siteName,
    url: origin,
    ...orgExtra,
  };
}

export function buildWebsiteSchema(origin: string, globalSeo?: PublicSeoGlobal | null) {
  const siteName = globalSeo?.siteTitle?.split('—')[0]?.trim() || 'Tisuka';
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteName,
    url: origin,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${origin}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbSchema(
  origin: string,
  items: Array<{ name: string; path: string }>,
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildAbsoluteUrl(origin, item.path),
    })),
  };
}

export function buildProductSchema(
  origin: string,
  product: {
    name: string;
    slug: string;
    description?: string | null;
    shortDesc?: string | null;
    sku?: string | null;
    brandName?: string | null;
    images?: Array<{ url: string }>;
    price: number;
    currency?: string;
    inStock?: boolean;
    ratingAvg?: number;
    reviewCount?: number;
  },
) {
  const url = buildAbsoluteUrl(origin, `/products/${product.slug}`);
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.shortDesc || product.description || product.name,
    sku: product.sku || undefined,
    image: (product.images || []).map((i) => i.url),
    ...(product.brandName ? { brand: { '@type': 'Brand', name: product.brandName } } : {}),
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: product.currency || 'INR',
      price: Number(product.price).toFixed(2),
      availability:
        product.inStock === false ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  };
  if (product.reviewCount && product.reviewCount > 0 && product.ratingAvg) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(product.ratingAvg).toFixed(1),
      reviewCount: product.reviewCount,
    };
  }
  return schema;
}

export function buildCollectionSchema(
  origin: string,
  opts: { name: string; description: string; path: string },
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: opts.name,
    description: opts.description,
    url: buildAbsoluteUrl(origin, opts.path),
  };
}

export function buildBlogPostingSchema(
  origin: string,
  post: {
    title: string;
    slug: string;
    excerpt?: string | null;
    coverImage?: string | null;
    publishedAt?: string | null;
    updatedAt?: string | null;
    authorName?: string | null;
  },
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt || post.title,
    url: buildAbsoluteUrl(origin, `/blog/${post.slug}`),
    ...(post.coverImage ? { image: [post.coverImage] } : {}),
    ...(post.publishedAt ? { datePublished: post.publishedAt } : {}),
    ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
    author: {
      '@type': 'Person',
      name: post.authorName || 'Tisuka Editorial',
    },
  };
}

export function buildFaqSchema(items: Array<{ question: string; answer: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}
