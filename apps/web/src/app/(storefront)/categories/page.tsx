import type { Metadata } from 'next';
import CategoriesClient from './CategoriesClient';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildBreadcrumbSchema,
  buildCollectionSchema,
  buildMetadataFromSeo,
  fetchSeoPayload,
  resolveSiteOrigin,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'categories');
  return buildMetadataFromSeo({
    seo,
    path: '/categories',
    fallbackTitle: 'Departments & Categories — Tisuka',
    fallbackDescription:
      'Explore all flagship product categories and specialized subcategories curated by Tisuka.',
  });
}

export default async function CategoriesPage() {
  const seo = await fetchSeoPayload('PAGE', 'categories');
  const origin = resolveSiteOrigin(seo?.global);

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema(origin, [
            { name: 'Home', path: '/' },
            { name: 'Categories', path: '/categories' },
          ]),
          buildCollectionSchema(origin, {
            name: 'Departments & Categories',
            description: 'Browse every flagship category and specialized subcategory.',
            path: '/categories',
          }),
        ]}
      />
      <CategoriesClient />
    </>
  );
}
