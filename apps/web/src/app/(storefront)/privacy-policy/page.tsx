import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/storefront/PolicyPageView';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'privacy-policy');
  return buildMetadataFromSeo({
    seo,
    path: '/privacy-policy',
    fallbackTitle: 'Privacy Policy — Tisuka',
    fallbackDescription:
      'How Tisuka protects your personal information, sessions, and prepaid payment security.',
  });
}

export default function PrivacyPolicyPage() {
  return (
    <PolicyPageView
      slug="privacy-policy"
      title="Privacy Policy"
      subtitle="How we protect your personal information, sessions, and payment security."
      sections={[
        {
          heading: 'Data Minimization & Encryption',
          body: 'We collect only the identity, shipping, and contact details required to fulfill your prepaid orders and provide warranty support. Card numbers and CVV codes are never stored on Tisuka servers.',
        },
        {
          heading: 'Customer Data Rights',
          body: 'You can export your complete account data in JSON format or submit an account deletion request at any time from your My Profile & Privacy dashboard.',
        },
      ]}
    />
  );
}
