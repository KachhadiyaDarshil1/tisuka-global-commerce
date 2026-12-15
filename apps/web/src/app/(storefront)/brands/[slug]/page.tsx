import type { Metadata } from 'next';
import BrandDetailClient from './BrandDetailClient';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildBreadcrumbSchema,
  buildCollectionSchema,
  buildMetadataFromSeo,
  fetchSeoPayload,
  fetchServerApiJson,
  resolveSiteOrigin,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

type BrandApi = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [seo, brand] = await Promise.all([
    fetchSeoPayload('BRAND', slug),
    fetchServerApiJson<BrandApi>(`/brands/${encodeURIComponent(slug)}`),
  ]);

  return buildMetadataFromSeo({
    seo,
    path: `/brands/${slug}`,
    fallbackTitle: brand?.name ? `${brand.name} Collection` : `${slug.replace(/-/g, ' ')} Collection`,
    fallbackDescription:
      brand?.description ||
      `Explore authentic ${brand?.name || slug.replace(/-/g, ' ')} products at Tisuka.`,
    fallbackImage: brand?.logoUrl,
  });
}

export default async function BrandDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [seo, brand] = await Promise.all([
    fetchSeoPayload('BRAND', slug),
    fetchServerApiJson<BrandApi>(`/brands/${encodeURIComponent(slug)}`),
  ]);
  const origin = resolveSiteOrigin(seo?.global);
  const name = brand?.name || slug.replace(/-/g, ' ');

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema(origin, [
            { name: 'Home', path: '/' },
            { name: 'Brands', path: '/brands' },
            { name, path: `/brands/${slug}` },
          ]),
          buildCollectionSchema(origin, {
            name: `${name} — Tisuka`,
            description: brand?.description || `Authentic ${name} collection.`,
            path: `/brands/${slug}`,
          }),
        ]}
      />
      <BrandDetailClient />
    </>
  );
}
