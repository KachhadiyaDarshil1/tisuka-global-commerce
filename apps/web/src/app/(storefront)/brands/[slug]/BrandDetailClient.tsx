'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { apiRequest } from '@/lib/api';
import { CatalogExplorer } from '@/components/storefront/CatalogExplorer';

export default function BrandDetailClient() {
  const { slug } = useParams<{ slug: string }>();
  const [brand, setBrand] = useState<any>(null);

  useEffect(() => {
    if (slug) apiRequest(`/brands/${slug}`).then(setBrand).catch(() => undefined);
  }, [slug]);

  return (
    <CatalogExplorer
      initialBrand={slug}
      heading={brand?.name || 'Brand Collection'}
      subheading={brand?.description || 'Authentic products directly from Tisuka.'}
    />
  );
}
