'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';

export default function CategoriesClient() {
  const [categories, setCategories] = useState<any[]>([]);

  useEffect(() => {
    apiRequest('/categories').then(setCategories).catch(() => undefined);
  }, []);

  const topLevel = categories.filter((c) => !c.parentId);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="font-editorial text-4xl font-bold text-slate-900">
        Departments & Categories
      </h1>
      <p className="mt-2 text-slate-600">
        Browse every flagship category and specialized subcategory.
      </p>

      <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {topLevel.map((cat) => (
          <div
            key={cat.id}
            className="rounded-2xl border border-stone-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition-shadow"
          >
            <Link href={`/categories/${cat.slug}`} className="block aspect-[3/2] bg-stone-100">
              <img
                src={cat.imageUrl || '/images/categories/audio.svg'}
                alt={cat.name}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </Link>
            <div className="p-5 space-y-3">
              <Link
                href={`/categories/${cat.slug}`}
                className="font-editorial text-xl font-bold text-slate-900 hover:text-amber-700"
              >
                {cat.name}
              </Link>
              <p className="text-sm text-slate-600">{cat.description}</p>
              {cat.children?.length > 0 && (
                <div className="pt-2 flex flex-wrap gap-2">
                  {cat.children.map((sub: any) => (
                    <Link
                      key={sub.id}
                      href={`/categories/${sub.slug}`}
                      className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-amber-100 hover:text-amber-900"
                    >
                      {sub.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
