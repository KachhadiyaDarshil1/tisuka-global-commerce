import type { Metadata } from 'next';
import SearchClient from './SearchClient';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'search');
  return buildMetadataFromSeo({
    seo,
    path: '/search',
    noIndex: true,
    noFollow: false,
    fallbackTitle: 'Search Catalog — Tisuka',
    fallbackDescription:
      'Search products, SKUs, categories, and ateliers across Tisuka.',
  });
}

export default function SearchPage() {
  return <SearchClient />;
}
