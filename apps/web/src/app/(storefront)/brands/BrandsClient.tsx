'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';

export default function BrandsClient() {
  const [brands, setBrands] = useState<any[]>([]);

  useEffect(() => {
    apiRequest('/brands').then(setBrands).catch(() => undefined);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="font-editorial text-4xl font-bold text-slate-900">
        House & Partner Brands
      </h1>
      <p className="mt-2 text-slate-600">
        Every brand carries full single-seller authenticity and manufacturer-backed warranties.
      </p>
      <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {brands.map((b) => (
          <Link
            key={b.id}
            href={`/brands/${b.slug}`}
            className="rounded-2xl border border-stone-200 bg-white p-6 hover:shadow-md transition-shadow space-y-4"
          >
            <img
              src={b.logoUrl || `/images/brands/${b.slug}.svg`}
              alt={b.name}
              loading="lazy"
              decoding="async"
              className="h-16 object-contain"
            />
            <div>
              <h2 className="font-editorial text-xl font-bold text-slate-900">{b.name}</h2>
              <p className="mt-1 text-sm text-slate-600">{b.description}</p>
            </div>
            <p className="text-xs font-semibold text-amber-700">
              {b._count?.products || 0} Products →
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
