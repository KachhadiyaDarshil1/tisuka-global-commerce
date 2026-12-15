import type { Metadata } from 'next';
import BlogDetailClient from './BlogDetailClient';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildBlogPostingSchema,
  buildBreadcrumbSchema,
  buildMetadataFromSeo,
  fetchSeoPayload,
  fetchServerApiJson,
  resolveSiteOrigin,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

type BlogPostApi = {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  coverImageUrl?: string | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
  authorName?: string | null;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [seo, post] = await Promise.all([
    fetchSeoPayload('BLOG', slug),
    fetchServerApiJson<BlogPostApi>(`/blog/${encodeURIComponent(slug)}`),
  ]);

  return buildMetadataFromSeo({
    seo,
    path: `/blog/${slug}`,
    type: 'article',
    fallbackTitle: post?.seoTitle || post?.title || 'Tisuka Journal Article',
    fallbackDescription:
      post?.seoDescription || post?.excerpt || 'Read engineering and design stories on Tisuka Journal.',
    fallbackImage: post?.coverImageUrl,
  });
}

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [seo, post] = await Promise.all([
    fetchSeoPayload('BLOG', slug),
    fetchServerApiJson<BlogPostApi>(`/blog/${encodeURIComponent(slug)}`),
  ]);
  const origin = resolveSiteOrigin(seo?.global);

  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema(origin, [
          { name: 'Home', path: '/' },
          { name: 'Journal', path: '/blog' },
          { name: post?.title || slug, path: `/blog/${slug}` },
        ])}
      />
      {post && (
        <JsonLd
          data={buildBlogPostingSchema(origin, {
            title: post.title,
            slug: post.slug || slug,
            excerpt: post.excerpt,
            coverImage: post.coverImageUrl,
            publishedAt: post.publishedAt,
            updatedAt: post.updatedAt,
            authorName: post.authorName,
          })}
        />
      )}
      <BlogDetailClient />
    </>
  );
}
