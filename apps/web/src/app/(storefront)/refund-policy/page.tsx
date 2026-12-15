import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/storefront/PolicyPageView';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'refund-policy');
  return buildMetadataFromSeo({
    seo,
    path: '/refund-policy',
    fallbackTitle: 'Prepaid Refund Policy — Tisuka',
    fallbackDescription: 'Traceable refunds directly back to your original prepaid payment method.',
  });
}

export default function RefundPolicyPage() {
  return (
    <PolicyPageView
      slug="refund-policy"
      title="Prepaid Refund Policy"
      subtitle="Fast, traceable refunds directly back to your original prepaid payment method."
      sections={[
        {
          heading: 'Source-Account Refund Guarantee',
          body: 'All approved full or partial refunds are linked directly to the original verified payment transaction and credited back to your original UPI ID, card, bank account, or PayPal wallet.',
        },
      ]}
    />
  );
}
