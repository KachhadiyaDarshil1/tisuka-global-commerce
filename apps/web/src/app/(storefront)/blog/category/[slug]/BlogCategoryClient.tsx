'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';

export default function BlogCategoryClient() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<any>({ posts: [], categories: [] });

  useEffect(() => {
    if (slug) apiRequest(`/blog?category=${slug}`).then(setData).catch(() => undefined);
  }, [slug]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex items-center justify-between border-b border-stone-200 pb-6">
        <h1 className="font-editorial text-3xl font-bold text-slate-900 capitalize">
          Category: {slug?.replace(/-/g, ' ')}
        </h1>
        <Link href="/blog" className="text-sm font-semibold text-amber-700 hover:underline">
          All Articles →
        </Link>
      </div>
      <div className="grid md:grid-cols-2 gap-8">
        {data.posts.map((post: any) => (
          <Link
            key={post.id}
            href={`/blog/${post.slug}`}
            className="rounded-2xl border border-stone-200 bg-white overflow-hidden hover:shadow-md"
          >
            <img
              src={post.coverImageUrl || '/images/products/placeholder.svg'}
              alt={post.title}
              loading="lazy"
              decoding="async"
              className="w-full h-56 object-cover"
            />
            <div className="p-6 space-y-2">
              <h2 className="font-editorial text-2xl font-bold text-slate-900">{post.title}</h2>
              <p className="text-sm text-slate-600">{post.excerpt}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
