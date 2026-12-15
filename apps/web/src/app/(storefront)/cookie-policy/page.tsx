import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/storefront/PolicyPageView';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'cookie-policy');
  return buildMetadataFromSeo({
    seo,
    path: '/cookie-policy',
    fallbackTitle: 'Cookie & Consent Policy — Tisuka',
    fallbackDescription: 'Essential session, security, and preference cookies on Tisuka.',
  });
}

export default function CookiePolicyPage() {
  return (
    <PolicyPageView
      slug="cookie-policy"
      title="Cookie & Consent Policy"
      subtitle="Essential session, security, and preference cookies."
      sections={[
        {
          heading: 'Strictly Necessary Cookies',
          body: 'We use secure HTTP-only cookies for customer authentication, CSRF protection, currency/country preferences, and persistent shopping bag continuity.',
        },
      ]}
    />
  );
}
