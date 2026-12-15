'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Heart, ShoppingBag, Star, ArrowLeftRight, Eye } from 'lucide-react';
import { formatMoney } from '@gcp/shared';
import { useStore } from '@/context/StoreContext';
import { apiRequest } from '@/lib/api';

export function ProductCard({ product }: { product: any }) {
  const { addToCart, toggleCompare, compareIds, customer, bootstrap, showToast } = useStore();
  const [quickView, setQuickView] = useState(false);
  const [adding, setAdding] = useState(false);

  const theme = bootstrap?.theme || {};
  const aspectClass =
    theme.imageRatio === '1:1'
      ? 'aspect-square'
      : theme.imageRatio === '3:4'
        ? 'aspect-[3/4]'
        : 'aspect-[4/5]';
  const cardSurfaceClass =
    theme.productCardStyle === 'minimal'
      ? 'border-transparent bg-transparent'
      : theme.productCardStyle === 'bordered'
        ? 'border-2 border-slate-300 bg-white'
        : 'border border-stone-200 bg-white hover:shadow-lg';
  const btnShapeClass =
    theme.buttonStyle === 'pill'
      ? 'rounded-full'
      : theme.buttonStyle === 'outline'
        ? 'rounded-xl border border-slate-900 bg-transparent text-slate-900 hover:bg-slate-900 hover:text-white'
        : 'rounded-xl bg-slate-900 text-white hover:bg-amber-700';

  const isCompared = compareIds.includes(product.id);
  const defaultVariant =
    product.variants?.find((v: any) => v.isDefault) || product.variants?.[0];

  const handleAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      await addToCart(product.id, defaultVariant?.id, 1);
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!customer) {
      showToast('Please sign in to save to your wishlist');
      return;
    }
    try {
      await apiRequest('/me/wishlist', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id }),
      });
      showToast('Saved to wishlist');
    } catch (err: any) {
      showToast(err.message);
    }
  };

  return (
    <>
      <div className={`group rounded-2xl overflow-hidden transition-all duration-300 flex flex-col ${cardSurfaceClass}`}>
        <Link
          href={`/products/${product.slug}`}
          className={`relative ${aspectClass} bg-stone-100 overflow-hidden block`}
        >
          <img
            src={product.primaryImage || '/images/products/placeholder.svg'}
            alt={product.primaryImageAlt || product.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          {product.badgeText && (
            <span className="absolute top-3 left-3 rounded-full bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-white">
              {product.badgeText}
            </span>
          )}
          {product.discountPercent > 0 && (
            <span className="absolute top-3 right-3 rounded-full bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white">
              -{product.discountPercent}%
            </span>
          )}
          <div className="absolute bottom-3 right-3 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={handleWishlist}
              className="rounded-full bg-white/95 p-2 shadow hover:bg-amber-50 text-slate-700"
              title="Add to Wishlist"
            >
              <Heart className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                toggleCompare(product.id);
              }}
              className={`rounded-full p-2 shadow ${
                isCompared ? 'bg-amber-600 text-white' : 'bg-white/95 text-slate-700 hover:bg-amber-50'
              }`}
              title="Compare"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setQuickView(true);
              }}
              className="rounded-full bg-white/95 p-2 shadow hover:bg-amber-50 text-slate-700"
              title="Quick View"
            >
              <Eye className="h-4 w-4" />
            </button>
          </div>
        </Link>

        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
          <div>
            {product.brand && (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                {product.brand.name}
              </p>
            )}
            <Link
              href={`/products/${product.slug}`}
              className="mt-1 block font-semibold text-slate-900 hover:text-amber-700 line-clamp-2 leading-snug"
            >
              {product.name}
            </Link>
            <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                {product.ratingAvg > 0 ? product.ratingAvg.toFixed(1) : 'New'}
              </span>
              {product.reviewCount > 0 && <span>({product.reviewCount})</span>}
              <span>•</span>
              <span className={product.inStock ? 'text-emerald-700' : 'text-rose-600'}>
                {product.inStock ? 'In Stock' : 'Out of Stock'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
            <div>
              <p className="text-base font-bold text-slate-900 tabular-nums">
                {formatMoney(product.price, product.currencyCode)}
              </p>
              {product.mrp > product.price && (
                <p className="text-xs text-slate-400 line-through tabular-nums">
                  {formatMoney(product.mrp, product.currencyCode)}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={!product.inStock || adding}
              onClick={handleAdd}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold disabled:opacity-40 transition-colors ${btnShapeClass}`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>{adding ? 'Adding...' : 'Add'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick View Modal */}
      {quickView && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 grid sm:grid-cols-2 gap-6 shadow-2xl">
            <img
              src={product.primaryImage || '/images/products/placeholder.svg'}
              alt={product.primaryImageAlt || product.name}
              decoding="async"
              className="rounded-xl w-full aspect-[4/5] object-cover bg-stone-100"
            />
            <div className="flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                  {product.brand?.name || 'Tisuka'}
                </p>
                <h3 className="font-editorial text-2xl font-bold text-slate-900 mt-1">
                  {product.name}
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  {product.shortDescription}
                </p>
                <p className="mt-4 text-2xl font-bold text-slate-900 tabular-nums">
                  {formatMoney(product.price, product.currencyCode)}
                </p>
                <p className="text-xs text-emerald-700 mt-1">
                  Eligible for 100% Prepaid Insured Delivery
                </p>
              </div>
              <div className="space-y-2 pt-4">
                <button
                  type="button"
                  onClick={async (e) => {
                    await handleAdd(e);
                    setQuickView(false);
                  }}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  Add to Bag
                </button>
                <div className="flex gap-2">
                  <Link
                    href={`/products/${product.slug}`}
                    className="flex-1 text-center rounded-xl border border-stone-300 py-2 text-sm font-medium hover:bg-stone-50"
                  >
                    Full Specifications
                  </Link>
                  <button
                    type="button"
                    onClick={() => setQuickView(false)}
                    className="rounded-xl border border-stone-300 px-4 py-2 text-sm hover:bg-stone-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
