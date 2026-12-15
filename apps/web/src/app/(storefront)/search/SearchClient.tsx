'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CatalogExplorer } from '@/components/storefront/CatalogExplorer';

function SearchInner() {
  const sp = useSearchParams();
  const q = sp.get('q') || '';
  return (
    <CatalogExplorer
      initialSearch={q}
      useSearchApi
      heading={q ? `Search Results for "${q}"` : 'Search Catalog'}
      subheading="Smart search across product names, SKUs, categories, and brands."
    />
  );
}

export default function SearchClient() {
  return (
    <Suspense fallback={<div className="p-12 text-center">Loading search...</div>}>
      <SearchInner />
    </Suspense>
  );
}
