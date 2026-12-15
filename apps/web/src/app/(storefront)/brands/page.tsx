import type { Metadata } from 'next';
import BrandsClient from './BrandsClient';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildBreadcrumbSchema,
  buildMetadataFromSeo,
  fetchSeoPayload,
  resolveSiteOrigin,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'brands');
  return buildMetadataFromSeo({
    seo,
    path: '/brands',
    fallbackTitle: 'House & Partner Brands — Tisuka',
    fallbackDescription:
      'Discover authentic house and partner ateliers available exclusively through Tisuka.',
  });
}

export default async function BrandsPage() {
  const seo = await fetchSeoPayload('PAGE', 'brands');
  const origin = resolveSiteOrigin(seo?.global);

  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema(origin, [
          { name: 'Home', path: '/' },
          { name: 'Brands', path: '/brands' },
        ])}
      />
      <BrandsClient />
    </>
  );
}
