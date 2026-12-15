import type { Metadata } from 'next';
import BlogClient from './BlogClient';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildBreadcrumbSchema,
  buildMetadataFromSeo,
  fetchSeoPayload,
  resolveSiteOrigin,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'blog');
  return buildMetadataFromSeo({
    seo,
    path: '/blog',
    fallbackTitle: 'Tisuka Journal — Engineering & Craftsmanship Notes',
    fallbackDescription:
      'Explore editorial engineering notes, acoustic reviews, horology guides, and global travel stories from Tisuka.',
  });
}

export default async function BlogPage() {
  const seo = await fetchSeoPayload('PAGE', 'blog');
  const origin = resolveSiteOrigin(seo?.global);

  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema(origin, [
          { name: 'Home', path: '/' },
          { name: 'Journal', path: '/blog' },
        ])}
      />
      <BlogClient />
    </>
  );
}
