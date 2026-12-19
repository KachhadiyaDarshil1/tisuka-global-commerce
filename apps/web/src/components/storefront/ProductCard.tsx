'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Heart, ShoppingCart, Star, ArrowLeftRight, Eye, Check, Loader2 } from 'lucide-react';
import { formatMoney } from '@gcp/shared';
import { useStore } from '@/context/StoreContext';
import { apiRequest } from '@/lib/api';

export function ProductCard({ product }: { product: any }) {
  const { addToCart, toggleCompare, compareIds, customer, bootstrap, showToast } = useStore();
  const [quickView, setQuickView] = useState(false);
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [wished, setWished] = useState(false);

  const theme = bootstrap?.theme || {};
  const aspectClass =
    theme.imageRatio === '1:1'
      ? 'aspect-square'
      : theme.imageRatio === '3:4'
        ? 'aspect-[3/4]'
        : 'aspect-[4/5]';
  const cardSurfaceClass =
    theme.productCardStyle === 'minimal'
      ? 'border-slate-100 bg-white'
      : theme.productCardStyle === 'bordered'
        ? 'border-2 border-slate-300 bg-white'
        : 'border border-slate-200 bg-white hover:shadow-md';

  const isCompared = compareIds.includes(product.id);
  const defaultVariant =
    product.variants?.find((v: any) => v.isDefault) || product.variants?.[0];

  const handleAdd = async (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    setAdding(true);
    try {
      await addToCart(product.id, defaultVariant?.id, 1, {
        rect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
        imageUrl: product.primaryImage || undefined,
      });
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 1400);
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
      setWished(true);
      setTimeout(() => setWished(false), 900);
      showToast('Saved to wishlist');
    } catch (err: any) {
      showToast(err.message);
    }
  };

  return (
    <>
      <div
        className={`group rounded-xl overflow-hidden transition-all duration-300 hover:-translate-y-1.5 hover:shadow-lg flex flex-col ${cardSurfaceClass}`}
      >
        <Link
          href={`/products/${product.slug}`}
          className={`relative ${aspectClass} bg-slate-50 overflow-hidden block`}
        >
          <img
            src={product.primaryImage || '/images/products/placeholder.svg'}
            alt={product.primaryImageAlt || product.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
          {product.badgeText && (
            <span className="tisuka-shimmer-wrap absolute top-2 left-2 rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
              {product.badgeText}
            </span>
          )}
          <button
            type="button"
            onClick={handleWishlist}
            className={`absolute top-2 right-2 rounded-full bg-white/95 p-1.5 shadow-sm border border-slate-200/80 transition-transform duration-300 ${
              wished ? 'scale-125 text-rose-600' : 'text-slate-600 hover:text-rose-600 hover:scale-110'
            }`}
            title="Save to Wishlist"
            aria-label="Save to Wishlist"
          >
            <Heart className={`h-4 w-4 ${wished ? 'fill-rose-600' : ''}`} />
          </button>
          <div className="absolute bottom-2 right-2 hidden sm:flex gap-1 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                toggleCompare(product.id);
              }}
              className={`rounded-full p-1.5 shadow-sm border border-slate-200/80 ${
                isCompared ? 'bg-slate-900 text-white' : 'bg-white/95 text-slate-700'
              }`}
              title="Compare"
              aria-label="Compare"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setQuickView(true);
              }}
              className="rounded-full bg-white/95 p-1.5 shadow-sm border border-slate-200/80 text-slate-700"
              title="Quick View"
              aria-label="Quick View"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          </div>
        </Link>

        <div className="p-3 flex-1 flex flex-col justify-between gap-2">
          <div className="space-y-1">
            <Link
              href={`/products/${product.slug}`}
              className="block text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-950 line-clamp-2 leading-snug"
            >
              {product.name}
            </Link>

            {/* Bold Meesho-style Price + MRP + % Off */}
            <div className="flex flex-wrap items-baseline gap-1.5 pt-0.5">
              <span className="text-base sm:text-lg font-bold text-slate-950 tabular-nums">
                {formatMoney(product.price, product.currencyCode)}
              </span>
              {product.mrp > product.price && (
                <span className="text-xs text-slate-400 line-through tabular-nums">
                  {formatMoney(product.mrp, product.currencyCode)}
                </span>
              )}
              {product.discountPercent > 0 && (
                <span className="text-xs font-semibold text-emerald-700">
                  {product.discountPercent}% off
                </span>
              )}
            </div>

            <div>
              <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {product.inStock ? '100% Prepaid Delivery' : 'Out of Stock'}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5 text-xs">
              {product.reviewCount > 0 && product.ratingAvg > 0 ? (
                <>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                    {product.ratingAvg.toFixed(1)}
                    <Star className="h-2.5 w-2.5 fill-white text-white" />
                  </span>
                  <span className="text-[11px] text-slate-500">({product.reviewCount})</span>
                </>
              ) : (
                <span className="text-[11px] font-medium text-slate-500">New Arrival</span>
              )}
            </div>

            <button
              type="button"
              disabled={!product.inStock || adding}
              onClick={handleAdd}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40 transition-all duration-300 active:scale-95 ${
                justAdded
                  ? 'bg-emerald-600 scale-105 shadow-md'
                  : 'hover:opacity-95 hover:shadow-sm'
              }`}
              style={justAdded ? undefined : { backgroundColor: 'var(--brand-accent, #9f2089)' }}
            >
              {adding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : justAdded ? (
                <Check className="h-3.5 w-3.5 animate-bounce" />
              ) : (
                <ShoppingCart className="h-3.5 w-3.5 transition-transform group-hover:rotate-[-6deg]" />
              )}
              <span>{adding ? 'Adding' : justAdded ? 'Added' : 'Add'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick View Modal */}
      {quickView && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-up">
          <div className="animate-scale-in bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 grid sm:grid-cols-2 gap-5 shadow-2xl">
            <img
              src={product.primaryImage || '/images/products/placeholder.svg'}
              alt={product.primaryImageAlt || product.name}
              decoding="async"
              className="rounded-xl w-full aspect-[4/5] object-cover bg-slate-50"
            />
            <div className="flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {product.brand?.name || 'Tisuka'}
                </p>
                <h3 className="text-xl font-bold text-slate-900 mt-1">{product.name}</h3>
                <p className="mt-2 text-sm text-slate-600 line-clamp-4">
                  {product.shortDescription}
                </p>
                <div className="mt-4 flex items-baseline gap-2">
                  <p className="text-2xl font-bold text-slate-950 tabular-nums">
                    {formatMoney(product.price, product.currencyCode)}
                  </p>
                  {product.mrp > product.price && (
                    <span className="text-sm text-slate-400 line-through tabular-nums">
                      {formatMoney(product.mrp, product.currencyCode)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-emerald-700 mt-1 font-medium">
                  100% Prepaid Insured Delivery
                </p>
              </div>
              <div className="space-y-2 pt-4">
                <button
                  type="button"
                  onClick={async (e) => {
                    await handleAdd(e);
                    setQuickView(false);
                  }}
                  className="w-full rounded-lg py-2.5 text-sm font-semibold text-white hover:opacity-90"
                  style={{ backgroundColor: 'var(--brand-accent, #9f2089)' }}
                >
                  Add to Cart
                </button>
                <div className="flex gap-2">
                  <Link
                    href={`/products/${product.slug}`}
                    className="flex-1 text-center rounded-lg border border-slate-300 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
                  >
                    View Details
                  </Link>
                  <button
                    type="button"
                    onClick={() => setQuickView(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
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
