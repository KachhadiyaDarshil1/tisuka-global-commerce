'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';

export default function BlogClient() {
  const [data, setData] = useState<any>({ posts: [], categories: [] });

  useEffect(() => {
    apiRequest('/blog').then(setData).catch(() => undefined);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-stone-200 pb-6">
        <h1 className="font-editorial text-4xl font-bold text-slate-900">Tisuka Journal</h1>
        <p className="mt-2 text-slate-600">
          Engineering notes, material craftsmanship, and global travel essays.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {data.categories.map((c: any) => (
            <Link
              key={c.id}
              href={`/blog/category/${c.slug}`}
              className="rounded-full border border-stone-300 bg-white px-3.5 py-1 text-xs font-medium text-slate-700 hover:border-amber-600"
            >
              {c.name} ({c._count?.posts || 0})
            </Link>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        {data.posts.map((post: any) => (
          <Link
            key={post.id}
            href={`/blog/${post.slug}`}
            className="rounded-2xl border border-stone-200 bg-white overflow-hidden hover:shadow-md transition-shadow"
          >
            <img
              src={post.coverImageUrl || '/images/products/placeholder.svg'}
              alt={post.title}
              loading="lazy"
              decoding="async"
              className="w-full h-56 object-cover"
            />
            <div className="p-6 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                {post.category?.name || 'Journal'}
              </p>
              <h2 className="font-editorial text-2xl font-bold text-slate-900">{post.title}</h2>
              <p className="text-sm text-slate-600">{post.excerpt}</p>
              <p className="text-xs text-slate-400 pt-2">{post.authorName}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
