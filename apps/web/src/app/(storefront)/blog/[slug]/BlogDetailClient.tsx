'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';

export default function BlogDetailClient() {
  const { slug } = useParams<{ slug: string }>();
  const [post, setPost] = useState<any>(null);

  useEffect(() => {
    if (slug) apiRequest(`/blog/${slug}`).then(setPost).catch(() => undefined);
  }, [slug]);

  if (!post) return <div className="p-16 text-center">Loading article...</div>;

  return (
    <article className="mx-auto max-w-3xl px-4 py-14 space-y-6">
      <Link href="/blog" className="text-xs font-semibold text-amber-700 hover:underline">
        ← Back to Journal
      </Link>
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {post.category?.name || 'Journal'} • {post.authorName}
      </p>
      <h1 className="font-editorial text-4xl font-bold text-slate-900">{post.title}</h1>
      <img
        src={post.coverImageUrl || '/images/products/placeholder.svg'}
        alt={post.title}
        className="w-full h-72 object-cover rounded-3xl border border-stone-200"
      />
      <div className="text-slate-700 leading-relaxed whitespace-pre-line text-base">
        {post.content}
      </div>
    </article>
  );
}
