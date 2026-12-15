import type { Metadata } from 'next';
import ContactClient from './ContactClient';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'contact');
  return buildMetadataFromSeo({
    seo,
    path: '/contact',
    fallbackTitle: 'Contact Us — Global Concierge & Support',
    fallbackDescription:
      'Contact Tisuka customer care for prepaid order assistance, international fulfillment inquiries, and warranty support.',
  });
}

export default function ContactPage() {
  return <ContactClient />;
}
