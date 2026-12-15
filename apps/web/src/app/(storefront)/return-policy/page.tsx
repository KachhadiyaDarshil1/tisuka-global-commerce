import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/storefront/PolicyPageView';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'return-policy');
  return buildMetadataFromSeo({
    seo,
    path: '/return-policy',
    fallbackTitle: 'Return & Replacement Policy — Tisuka',
    fallbackDescription: '14-day transparent return and replacement coverage.',
  });
}

export default function ReturnPolicyPage() {
  return (
    <PolicyPageView
      slug="return-policy"
      title="Return & Replacement Policy"
      subtitle="14-day transparent return and replacement coverage."
      sections={[
        {
          heading: 'Eligibility Window',
          body: 'Delivered items in original unused condition with intact serial tags may be submitted for return or replacement within 14 days from your Customer Account portal.',
        },
      ]}
    />
  );
}
