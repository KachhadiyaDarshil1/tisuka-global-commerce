import type { Metadata } from 'next';
import CategoryDetailClient from './CategoryDetailClient';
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

type CategoryApi = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  imageUrl?: string | null;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [seo, category] = await Promise.all([
    fetchSeoPayload('CATEGORY', slug),
    fetchServerApiJson<CategoryApi>(`/categories/${encodeURIComponent(slug)}`),
  ]);

  return buildMetadataFromSeo({
    seo,
    path: `/categories/${slug}`,
    fallbackTitle:
      category?.seoTitle || category?.name || `${slug.replace(/-/g, ' ')} Collection`,
    fallbackDescription:
      category?.seoDescription ||
      category?.description ||
      `Shop authentic ${category?.name || slug.replace(/-/g, ' ')} essentials with insured global delivery.`,
    fallbackImage: category?.imageUrl,
  });
}

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [seo, category] = await Promise.all([
    fetchSeoPayload('CATEGORY', slug),
    fetchServerApiJson<CategoryApi>(`/categories/${encodeURIComponent(slug)}`),
  ]);
  const origin = resolveSiteOrigin(seo?.global);
  const name = category?.name || slug.replace(/-/g, ' ');

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema(origin, [
            { name: 'Home', path: '/' },
            { name: 'Categories', path: '/categories' },
            { name, path: `/categories/${slug}` },
          ]),
          buildCollectionSchema(origin, {
            name,
            description: category?.description || `Curated ${name} catalog.`,
            path: `/categories/${slug}`,
          }),
        ]}
      />
      <CategoryDetailClient />
    </>
  );
}
