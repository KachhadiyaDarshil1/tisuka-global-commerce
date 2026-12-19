'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, Truck, BadgeCheck, ArrowRight } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { DynamicSectionRenderer } from '@/components/storefront/DynamicSectionRenderer';
import { ProductCard } from '@/components/storefront/ProductCard';
import { CatalogExplorer } from '@/components/storefront/CatalogExplorer';
import { RevealOnScroll } from '@/components/storefront/MotionPrimitives';

export default function HomeClient() {
  const { country, currency, recentIds, bootstrap } = useStore();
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

  const brandName = bootstrap?.theme?.brandName || 'Tisuka';
  const tagline = bootstrap?.settings?.['store.tagline'] || 'Crafted For Modern Kitchen';
  const sections = pageData?.sections || [];
  const recentProducts = products.filter((p) => recentIds.includes(p.id)).slice(0, 4);

  if (loading && !pageData) {
    return (
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-8 space-y-6 animate-pulse">
        <div className="h-48 sm:h-64 rounded-2xl bg-slate-100" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="h-64 rounded-xl bg-slate-100" />
          <div className="h-64 rounded-xl bg-slate-100" />
          <div className="h-64 rounded-xl bg-slate-100" />
          <div className="h-64 rounded-xl bg-slate-100" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white">
      {sections.length > 0 ? (
        <>
          {sections.map((section: any) => (
            <DynamicSectionRenderer
              key={section.id}
              section={section}
              products={products}
              categories={categories}
              brands={brands}
              posts={posts}
            />
          ))}
        </>
      ) : (
        <>
          {/* Compact Animated Meesho-Style Hero & Title Banner */}
          <section className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 pt-5 pb-3">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-fuchsia-50 via-white to-amber-50 animate-gradient-shift p-5 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-fuchsia-200/35 blur-2xl animate-float-slow"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-14 left-1/3 h-40 w-40 rounded-full bg-amber-200/35 blur-2xl animate-float-slow"
              />
              <div className="relative space-y-2.5 max-w-xl">
                <span
                  className="tisuka-shimmer-wrap animate-fade-up inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-semibold text-white shadow-sm"
                  style={{ backgroundColor: 'var(--brand-accent, #9f2089)' }}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-ping" />
                  <span>{tagline}</span>
                </span>
                <h1
                  style={{ animationDelay: '90ms' }}
                  className="animate-fade-up text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-950 leading-tight"
                >
                  Simple Everyday Shopping Direct From {brandName}
                </h1>
                <p
                  style={{ animationDelay: '180ms' }}
                  className="animate-fade-up text-xs sm:text-sm text-slate-600"
                >
                  Direct factory-to-home quality with 100% prepaid insured global checkout and real-time tracking.
                </p>
                <div
                  style={{ animationDelay: '260ms' }}
                  className="animate-fade-up flex flex-wrap gap-2.5 pt-1"
                >
                  <Link
                    href="/products"
                    className="group tisuka-shimmer-wrap inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:opacity-95 hover:-translate-y-0.5 transition-all duration-300 shadow-sm"
                    style={{ backgroundColor: 'var(--brand-accent, #9f2089)' }}
                  >
                    <span>Shop All Products</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                  </Link>
                  <Link
                    href="/categories"
                    className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 hover:-translate-y-0.5 transition-all duration-300"
                  >
                    Browse Categories
                  </Link>
                </div>
              </div>

              <div className="relative grid grid-cols-3 gap-2.5 w-full md:w-auto shrink-0">
                <div
                  style={{ animationDelay: '140ms' }}
                  className="animate-fade-up rounded-xl bg-white/95 border border-slate-200/80 p-3 text-center hover:-translate-y-1 hover:shadow-md transition-all duration-300"
                >
                  <ShieldCheck className="h-5 w-5 mx-auto text-emerald-600 animate-float-slow" />
                  <p className="mt-1.5 text-[11px] font-semibold text-slate-800">100% Prepaid</p>
                </div>
                <div
                  style={{ animationDelay: '220ms' }}
                  className="animate-fade-up rounded-xl bg-white/95 border border-slate-200/80 p-3 text-center hover:-translate-y-1 hover:shadow-md transition-all duration-300"
                >
                  <Truck className="h-5 w-5 mx-auto text-slate-800 animate-float-slow" />
                  <p className="mt-1.5 text-[11px] font-semibold text-slate-800">Insured Delivery</p>
                </div>
                <div
                  style={{ animationDelay: '300ms' }}
                  className="animate-fade-up rounded-xl bg-white/95 border border-slate-200/80 p-3 text-center hover:-translate-y-1 hover:shadow-md transition-all duration-300"
                >
                  <BadgeCheck className="h-5 w-5 mx-auto text-amber-600 animate-float-slow" />
                  <p className="mt-1.5 text-[11px] font-semibold text-slate-800">Direct Store</p>
                </div>
              </div>
            </div>
          </section>

          {/* Horizontal Category Pills (Real DB Categories) */}
          {categories.length > 0 && (
            <RevealOnScroll className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-3">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">Top Categories</h2>
                <Link href="/categories" className="text-xs font-semibold text-slate-600 hover:text-slate-950 transition-colors">
                  View All →
                </Link>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {categories.slice(0, 12).map((c: any) => (
                  <Link
                    key={c.id}
                    href={`/categories/${c.slug}`}
                    className="group shrink-0 w-24 sm:w-28 rounded-xl border border-slate-200 bg-white p-2.5 text-center hover:shadow-md hover:-translate-y-1 hover:border-[var(--brand-accent,#9f2089)] transition-all duration-300"
                  >
                    <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 overflow-hidden border border-slate-200 flex items-center justify-center transition-transform duration-300 group-hover:scale-110">
                      {c.imageUrl ? (
                        <img src={c.imageUrl} alt={c.name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-sm font-bold text-slate-600">{c.name?.slice(0, 2)}</span>
                      )}
                    </div>
                    <p className="mt-2 text-xs font-medium text-slate-800 line-clamp-1">{c.name}</p>
                  </Link>
                ))}
              </div>
            </RevealOnScroll>
          )}

          {/* Main Meesho-Style Products For You Explorer */}
          <RevealOnScroll delayMs={60}>
            <CatalogExplorer
              heading="Products For You"
              subheading="Filter by category, brand, price, or rating."
            />
          </RevealOnScroll>
        </>
      )}

      {recentProducts.length > 0 && (
        <RevealOnScroll className="py-10 bg-slate-50 border-t border-slate-200">
          <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 mb-4">
              Recently Viewed
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {recentProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </RevealOnScroll>
      )}
    </div>
  );
}
