import type { Metadata } from 'next';
import BlogCategoryClient from './BlogCategoryClient';
import { buildMetadataFromSeo, fetchSeoPayload } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const seo = await fetchSeoPayload('BLOG_CATEGORY', slug);
  const label = slug.replace(/-/g, ' ');
  return buildMetadataFromSeo({
    seo,
    path: `/blog/category/${slug}`,
    fallbackTitle: `${label} — Tisuka Journal`,
    fallbackDescription: `Browse articles in ${label} on the Tisuka Journal.`,
  });
}

export default function BlogCategoryPage() {
  return <BlogCategoryClient />;
}
