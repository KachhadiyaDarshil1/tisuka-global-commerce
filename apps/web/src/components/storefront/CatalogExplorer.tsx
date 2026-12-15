'use client';

import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { ProductCard } from '@/components/storefront/ProductCard';
import { SlidersHorizontal } from 'lucide-react';

export function CatalogExplorer({
  initialCategory = '',
  initialBrand = '',
  initialSearch = '',
  useSearchApi = false,
  heading = 'All Products',
  subheading = 'Precision crafted essentials with global prepaid delivery.',
}: {
  initialCategory?: string;
  initialBrand?: string;
  initialSearch?: string;
  useSearchApi?: boolean;
  heading?: string;
  subheading?: string;
}) {
  const { country, currency } = useStore();
  const [products, setProducts] = useState<any[]>([]);
  const [pagination, setPagination] = useState<{ page: number; total: number; totalPages: number }>({
    page: 1,
    total: 0,
    totalPages: 1,
  });
  const [categories, setCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [category, setCategory] = useState(initialCategory);
  const [brand, setBrand] = useState(initialBrand);
  const [search, setSearch] = useState(initialSearch);
  const [sort, setSort] = useState('popularity');
  const [inStock, setInStock] = useState(false);
  const [minRating, setMinRating] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setCategory(initialCategory);
    setBrand(initialBrand);
    setSearch(initialSearch);
    setPage(1);
  }, [initialCategory, initialBrand, initialSearch]);

  useEffect(() => {
    Promise.all([apiRequest('/categories'), apiRequest('/brands')])
      .then(([c, b]) => {
        setCategories(c || []);
        setBrands(b || []);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    setErrorMsg('');
    const useDedicatedSearch = useSearchApi || search.trim().length > 0;
    const params = new URLSearchParams({
      page: String(page),
      limit: '12',
      country,
      currency,
      sort,
    });
    if (category) params.set('category', category);
    if (brand) params.set('brand', brand);
    if (search.trim()) {
      params.set(useDedicatedSearch ? 'q' : 'search', search.trim());
    }
    if (inStock) params.set('inStock', 'true');
    if (minRating) params.set('rating', minRating);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);

    const endpoint = useDedicatedSearch
      ? `/search?${params.toString()}`
      : `/products?${params.toString()}`;

    apiRequest(endpoint)
      .then((res) => {
        setProducts(res.items || []);
        setPagination(
          res.pagination || {
            page,
            total: (res.items || []).length,
            totalPages: 1,
          },
        );
      })
      .catch((err: any) => {
        setProducts([]);
        setErrorMsg(err?.message || 'Unable to load catalog results right now.');
      })
      .finally(() => setLoading(false));
  }, [useSearchApi, country, currency, category, brand, search, sort, inStock, minRating, minPrice, maxPrice, page]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-stone-200">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-slate-900">
            {heading}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{subheading}</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800"
          >
            <option value="popularity">Sort: Popularity</option>
            <option value="best_selling">Best Selling</option>
            <option value="newest">Newest Arrivals</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Customer Rating</option>
          </select>
        </div>
      </div>

      <div className="mt-8 grid lg:grid-cols-12 gap-8">
        {/* Filter Sidebar */}
        <aside className="lg:col-span-3 space-y-6">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-5">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <SlidersHorizontal className="h-4 w-4 text-amber-700" />
              <span>Filter Catalog</span>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Search Keywords / SKU
              </label>
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. Kinetix, AUR-..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.parentId ? `↳ ${c.name}` : c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Brand
              </label>
              <select
                value={brand}
                onChange={(e) => {
                  setBrand(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="">All Brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Min ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => {
                    setMinPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder="0"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Max ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => {
                    setMaxPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Any"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Minimum Rating
              </label>
              <select
                value={minRating}
                onChange={(e) => {
                  setMinRating(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="">Any Rating</option>
                <option value="4">4★ & above</option>
                <option value="3">3★ & above</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={inStock}
                onChange={(e) => {
                  setInStock(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-stone-300"
              />
              <span>In Stock Only</span>
            </label>

            <button
              type="button"
              onClick={() => {
                setCategory('');
                setBrand('');
                setSearch('');
                setInStock(false);
                setMinRating('');
                setMinPrice('');
                setMaxPrice('');
                setPage(1);
              }}
              className="w-full rounded-lg border border-stone-300 py-2 text-xs font-semibold text-slate-700 hover:bg-stone-50"
            >
              Reset Filters
            </button>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9 space-y-6">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              {errorMsg}
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {products.length} of {pagination.total} result{pagination.total === 1 ? '' : 's'} (PostgreSQL catalog search)
            </span>
            {pagination.totalPages > 1 && (
              <span>Page {pagination.page} of {pagination.totalPages}</span>
            )}
          </div>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-80 rounded-2xl bg-stone-200" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center">
              <h3 className="font-editorial text-xl font-bold text-slate-900">
                No matching products found
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Try clearing one of your active filters or searching a different SKU/brand.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-xs font-medium text-slate-600">
                    Page {pagination.page} / {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
