import type { Metadata } from 'next';
import {
  buildBreadcrumbSchema,
  buildMetadataFromSeo,
  buildProductSchema,
  fetchSeoPayload,
  fetchServerApiJson,
  resolveSiteOrigin,
} from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import ProductDetailClient from './ProductDetailClient';

export const dynamic = 'force-dynamic';

type ProductApi = {
  id: string;
  name: string;
  slug: string;
  sku?: string;
  shortDescription?: string | null;
  description?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  primaryImage?: string | null;
  images?: Array<{ url: string; altText?: string | null }>;
  brand?: { name: string; slug: string } | null;
  categories?: Array<{ name: string; slug: string }>;
  price: number;
  currencyCode?: string;
  inStock?: boolean;
  ratingAvg?: number;
  reviewCount?: number;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [seo, product] = await Promise.all([
    fetchSeoPayload('PRODUCT', slug),
    fetchServerApiJson<ProductApi>(`/products/${encodeURIComponent(slug)}`),
  ]);

  return buildMetadataFromSeo({
    seo,
    path: `/products/${slug}`,
    fallbackTitle:
      product?.seoTitle || product?.name || `Product Details — ${slug.replace(/-/g, ' ')}`,
    fallbackDescription:
      product?.seoDescription ||
      product?.shortDescription ||
      product?.description?.slice(0, 160) ||
      'Authentic single-seller luxury and engineering essentials with 100% insured prepaid global shipping.',
    fallbackImage: product?.primaryImage || product?.images?.[0]?.url,
  });
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [seo, product] = await Promise.all([
    fetchSeoPayload('PRODUCT', slug),
    fetchServerApiJson<ProductApi>(`/products/${encodeURIComponent(slug)}`),
  ]);
  const origin = resolveSiteOrigin(seo?.global);

  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Products', path: '/products' },
    ...(product?.categories?.[0]
      ? [{ name: product.categories[0].name, path: `/categories/${product.categories[0].slug}` }]
      : []),
    { name: product?.name || slug, path: `/products/${slug}` },
  ];

  return (
    <>
      <JsonLd data={buildBreadcrumbSchema(origin, breadcrumbs)} />
      {product && (
        <JsonLd
          data={buildProductSchema(origin, {
            name: product.name,
            slug: product.slug || slug,
            shortDesc: product.shortDescription,
            description: product.description,
            sku: product.sku,
            brandName: product.brand?.name,
            images: product.images?.length
              ? product.images
              : product.primaryImage
                ? [{ url: product.primaryImage }]
                : [],
            price: product.price,
            currency: product.currencyCode || 'INR',
            inStock: product.inStock,
            ratingAvg: product.ratingAvg,
            reviewCount: product.reviewCount,
          })}
        />
      )}
      <ProductDetailClient />
    </>
  );
}
