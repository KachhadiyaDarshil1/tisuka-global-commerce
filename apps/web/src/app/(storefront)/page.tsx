import type { Metadata } from 'next';
import HomeClient from './HomeClient';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'home');
  return buildMetadataFromSeo({
    seo,
    path: '/',
    fallbackTitle:
      seo?.global?.siteTitle ||
      'Tisuka — Precision Lifestyle, Acoustics & Travel Essentials',
    fallbackDescription:
      seo?.global?.defaultDescription ||
      'Direct-from-atelier luxury electronics, Swiss-inspired timepieces, studio acoustics, and travel essentials. 100% insured prepaid global delivery.',
  });
}

export default function HomePage() {
  return <HomeClient />;
}
