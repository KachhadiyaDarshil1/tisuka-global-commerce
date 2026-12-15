'use client';

import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { DynamicSectionRenderer } from '@/components/storefront/DynamicSectionRenderer';
import { ProductCard } from '@/components/storefront/ProductCard';

export default function HomeClient() {
  const { country, currency, recentIds } = useStore();
  const [pageData, setPageData] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest('/pages/home').catch(() => ({ sections: [] })),
      apiRequest(`/products?limit=12&country=${country}&currency=${currency}`).catch(() => ({ items: [] })),
      apiRequest('/categories').catch(() => []),
      apiRequest('/brands').catch(() => []),
      apiRequest('/blog').catch(() => ({ posts: [] })),
    ])
      .then(([pg, prodRes, cats, brs, blogRes]) => {
        setPageData(pg);
        setProducts(prodRes.items || []);
        setCategories(cats || []);
        setBrands(brs || []);
        setPosts(blogRes.posts || []);
      })
      .finally(() => setLoading(false));
  }, [country, currency]);

  const recentProducts = products.filter((p) => recentIds.includes(p.id)).slice(0, 4);

  if (loading && !pageData) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 space-y-8 animate-pulse">
        <div className="h-96 rounded-3xl bg-stone-200" />
        <div className="grid grid-cols-4 gap-6">
          <div className="h-72 rounded-2xl bg-stone-200" />
          <div className="h-72 rounded-2xl bg-stone-200" />
          <div className="h-72 rounded-2xl bg-stone-200" />
          <div className="h-72 rounded-2xl bg-stone-200" />
        </div>
      </div>
    );
  }

  return (
    <div>
      {(pageData?.sections || []).map((section: any) => (
        <DynamicSectionRenderer
          key={section.id}
          section={section}
          products={products}
          categories={categories}
          brands={brands}
          posts={posts}
        />
      ))}

      {recentProducts.length > 0 && (
        <section className="py-14 bg-stone-50 border-t border-stone-200">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="font-editorial text-2xl font-bold text-slate-900 mb-6">
              Recently Viewed
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {recentProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
