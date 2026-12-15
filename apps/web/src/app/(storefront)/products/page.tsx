import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/storefront/CatalogExplorer';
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
  const seo = await fetchSeoPayload('PAGE', 'products');
  return buildMetadataFromSeo({
    seo,
    path: '/products',
    fallbackTitle: 'All Products — Complete Global Catalog',
    fallbackDescription:
      'Browse the complete Tisuka collection across acoustics, horology, travel leather, and workspace essentials with insured prepaid delivery.',
  });
}

export default async function AllProductsPage() {
  const seo = await fetchSeoPayload('PAGE', 'products');
  const origin = resolveSiteOrigin(seo?.global);

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema(origin, [
            { name: 'Home', path: '/' },
            { name: 'Products', path: '/products' },
          ]),
          buildCollectionSchema(origin, {
            name: 'All Products — Tisuka',
            description: 'Complete curated single-seller catalog.',
            path: '/products',
          }),
        ]}
      />
      <CatalogExplorer />
    </>
  );
}
