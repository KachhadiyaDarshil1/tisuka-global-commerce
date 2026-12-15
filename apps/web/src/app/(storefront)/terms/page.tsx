import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/storefront/PolicyPageView';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'terms');
  return buildMetadataFromSeo({
    seo,
    path: '/terms',
    fallbackTitle: 'Terms & Conditions — Tisuka',
    fallbackDescription: 'Terms governing prepaid purchases on the Tisuka storefront.',
  });
}

export default function TermsPage() {
  return (
    <PolicyPageView
      slug="terms"
      title="Terms & Conditions"
      subtitle="Terms governing purchases on the Tisuka single-seller storefront."
      sections={[
        {
          heading: 'Order Confirmation & Prepaid Verification',
          body: 'An order is confirmed exclusively after cryptographic gateway verification of your prepaid payment. Unpaid or failed attempts do not create binding orders and release reserved stock immediately.',
        },
        {
          heading: 'Pricing, Taxes & Currencies',
          body: 'Prices, applicable regional GST/VAT, exchange rates, and shipping charges are locked at the moment of verified payment capture and recorded permanently on your tax invoice.',
        },
      ]}
    />
  );
}
