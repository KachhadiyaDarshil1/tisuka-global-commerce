'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { CatalogExplorer } from '@/components/storefront/CatalogExplorer';

export default function CategoryDetailClient() {
  const { slug } = useParams<{ slug: string }>();
  const [category, setCategory] = useState<any>(null);

  useEffect(() => {
    if (slug) {
      apiRequest(`/categories/${slug}`).then(setCategory).catch(() => undefined);
    }
  }, [slug]);

  return (
    <div>
      {category?.children?.length > 0 && (
        <div className="bg-stone-100 border-b border-stone-200 py-3 px-4">
          <div className="mx-auto max-w-7xl flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-500 uppercase tracking-wider mr-2">
              Subcategories:
            </span>
            {category.children.map((sub: any) => (
              <Link
                key={sub.id}
                href={`/categories/${sub.slug}`}
                className="rounded-full bg-white border border-stone-300 px-3 py-1 font-medium text-slate-800 hover:border-amber-600"
              >
                {sub.name}
              </Link>
            ))}
          </div>
        </div>
      )}
      <CatalogExplorer
        initialCategory={slug}
        heading={category?.name || 'Category Collection'}
        subheading={category?.description || 'Explore curated products in this category.'}
      />
    </div>
  );
}
