import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/storefront/PolicyPageView';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'shipping-policy');
  return buildMetadataFromSeo({
    seo,
    path: '/shipping-policy',
    fallbackTitle: 'Shipping & Customs Policy — Tisuka',
    fallbackDescription: 'Insured domestic Indian and international air express logistics.',
  });
}

export default function ShippingPolicyPage() {
  return (
    <PolicyPageView
      slug="shipping-policy"
      title="Shipping & Customs Policy"
      subtitle="Insured domestic Indian and international air express logistics."
      sections={[
        {
          heading: 'Domestic India Fulfillment',
          body: 'Orders above ₹2,999 qualify for complimentary insured air shipping across serviceable Indian PIN codes via Shiprocket Express and BlueDart.',
        },
        {
          heading: 'International Delivery & Duty Estimates',
          body: 'International orders to the US, UK, EU, UAE, and Singapore ship via DHL Express or FedEx Priority. Estimated import duties are displayed transparently at checkout.',
        },
      ]}
    />
  );
}
