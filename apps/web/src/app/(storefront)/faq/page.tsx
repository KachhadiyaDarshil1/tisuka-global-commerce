import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/storefront/PolicyPageView';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildFaqSchema, buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

const FAQ_SECTIONS = [
  {
    heading: 'Do you offer Cash on Delivery (COD)?',
    body: 'No. Tisuka operates strictly on 100% prepaid payment methods (UPI, Debit/Credit Cards, Net Banking, Wallets, Apple Pay, Google Pay, and PayPal) to guarantee priority inventory allocation and insured air transit.',
  },
  {
    heading: 'How long does international shipping take?',
    body: 'Domestic India orders ship within 24 hours and arrive in 2–4 business days. International DHL Express and FedEx Priority shipments arrive in 3–6 business days with full tracking.',
  },
  {
    heading: 'How are refunds processed for prepaid orders?',
    body: 'Approved refunds are credited exclusively back to the original verified prepaid payment instrument within 3–5 business days.',
  },
];

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'faq');
  return buildMetadataFromSeo({
    seo,
    path: '/faq',
    fallbackTitle: 'Frequently Asked Questions — Tisuka',
    fallbackDescription:
      'Answers on 100% prepaid checkout, international air shipping, customs duties, warranties, and returns.',
  });
}

export default function FaqPage() {
  return (
    <>
      <JsonLd
        data={buildFaqSchema(
          FAQ_SECTIONS.map((s) => ({ question: s.heading, answer: s.body })),
        )}
      />
      <PolicyPageView
        slug="faq"
        title="Frequently Asked Questions"
        subtitle="Answers on prepaid checkout, international shipping, customs duties, warranties, and returns."
        sections={FAQ_SECTIONS}
      />
    </>
  );
}
