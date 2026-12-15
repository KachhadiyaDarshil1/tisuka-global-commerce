import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/storefront/PolicyPageView';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'about');
  return buildMetadataFromSeo({
    seo,
    path: '/about',
    fallbackTitle: 'About Tisuka — Single-Seller House',
    fallbackDescription:
      'Learn about Tisuka direct single-seller provenance, Swiss-inspired horology, studio acoustics, and 100% insured prepaid logistics.',
  });
}

export default function AboutPage() {
  return (
    <PolicyPageView
      slug="about"
      title="About Tisuka"
      subtitle="Single-seller international flagship committed to precision engineering, transparent pricing, and 100% insured prepaid logistics."
      sections={[
        {
          heading: 'Direct Single-Seller Provenance',
          body: 'Unlike multi-vendor marketplaces, Tisuka operates exclusively as a single-seller house. Every timepiece, acoustic headphone, studio instrument, and full-grain leather piece is inspected, serialized, and dispatched directly from our owned fulfillment hubs.',
        },
        {
          heading: 'Prepaid Trust & Zero Hidden Friction',
          body: 'By operating on a strictly 100% prepaid model using encrypted UPI, Credit/Debit Cards, Net Banking, Apple Pay, Google Pay, and PayPal, every confirmed order receives immediate inventory allocation and priority insured air dispatch.',
        },
      ]}
    />
  );
}
