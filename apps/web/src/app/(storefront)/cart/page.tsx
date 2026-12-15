'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Trash2, ShieldCheck, ArrowRight, Tag } from 'lucide-react';
import { formatMoney } from '@gcp/shared';
import { useStore } from '@/context/StoreContext';

export default function CartPage() {
  const { cart, updateCartQty, applyCoupon, showToast } = useStore();
  const [couponInput, setCouponInput] = useState('');
  const [error, setError] = useState('');

  const items = cart?.items || [];

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await applyCoupon(couponInput.trim());
      setCouponInput('');
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-slate-900">
        Shopping Bag
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        100% Prepaid Insured Checkout • Global Express Logistics
      </p>

      {items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-12 text-center space-y-4">
          <p className="text-slate-600">Your shopping bag is currently empty.</p>
          <Link
            href="/products"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-amber-700"
          >
            <span>Explore Products</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 min-w-0 space-y-4">
            {items.map((item: any) => (
              <div
                key={item.id}
                className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 flex flex-wrap sm:flex-nowrap gap-4 items-center"
              >
                <img
                  src={item.imageUrl || '/images/products/placeholder.svg'}
                  alt={item.name}
                  className="h-24 w-20 rounded-xl object-cover bg-stone-100 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <Link
                    href={`/products/${item.slug}`}
                    className="font-semibold text-slate-900 hover:text-amber-700 block truncate"
                  >
                    {item.name}
                  </Link>
                  {item.variantTitle && (
                    <p className="text-xs text-slate-500 mt-0.5">{item.variantTitle}</p>
                  )}
                  <p className="text-xs font-mono text-slate-400 mt-0.5">SKU: {item.sku}</p>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="inline-flex items-center rounded-lg border border-stone-300">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.id, item.quantity - 1)}
                        className="px-2.5 py-1 text-sm font-bold"
                      >
                        -
                      </button>
                      <span className="px-3 text-sm font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.id, item.quantity + 1)}
                        className="px-2.5 py-1 text-sm font-bold"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, 0).then(() => showToast('Item removed'))}
                      className="text-xs text-rose-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                </div>
                <div className="text-right shrink-0 ml-auto sm:ml-0">
                  <p className="font-bold text-slate-900 tabular-nums">
                    {formatMoney(item.lineTotal, cart.currencyCode)}
                  </p>
                  <p className="text-xs text-slate-400 tabular-nums">
                    {formatMoney(item.unitPrice, cart.currencyCode)} each
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-4 min-w-0 space-y-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-4">
              <h2 className="font-editorial text-xl font-bold text-slate-900">
                Order Summary
              </h2>

              <form onSubmit={handleCoupon} className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Promo code (e.g. WELCOME10)"
                    className="flex-1 min-w-0 rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase"
                  />
                  <button className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
                    Apply
                  </button>
                </div>
                {error && <p className="text-xs text-rose-600">{error}</p>}
                {cart.couponCode && (
                  <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Tag className="h-3.5 w-3.5" /> {cart.couponCode} applied
                    </span>
                    <button
                      type="button"
                      onClick={() => applyCoupon(null)}
                      className="underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </form>

              <div className="space-y-2 text-sm border-t border-stone-200 pt-4">
                <div className="flex justify-between">
                  <span className="text-slate-600">Subtotal</span>
                  <span className="font-medium tabular-nums">
                    {formatMoney(cart.subtotal, cart.currencyCode)}
                  </span>
                </div>
                {cart.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>
                      Discount
                      {cart.appliedPromotionName ? ` (${cart.appliedPromotionName})` : ''}
                    </span>
                    <span className="tabular-nums">
                      -{formatMoney(cart.discountAmount, cart.currencyCode)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    {cart.taxMode === 'TAX_INCLUSIVE'
                      ? `Included Tax (${cart.taxRatePct}%)`
                      : `Estimated Tax (${cart.taxRatePct}%)`}
                  </span>
                  <span className="tabular-nums">
                    {formatMoney(cart.taxAmount, cart.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Insured Shipping ({cart.countryCode})</span>
                  <span className="tabular-nums">
                    {cart.shippingAmount === 0
                      ? 'FREE'
                      : formatMoney(cart.shippingAmount, cart.currencyCode)}
                  </span>
                </div>
                {cart.dutyEstimateAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Est. Import Duty</span>
                    <span className="tabular-nums">
                      {formatMoney(cart.dutyEstimateAmount, cart.currencyCode)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-bold text-slate-900">
                  <span>Total Payable</span>
                  <span className="tabular-nums">
                    {formatMoney(cart.totalAmount, cart.currencyCode)}
                  </span>
                </div>
              </div>

              <Link
                href="/checkout"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3.5 text-sm font-semibold text-white hover:bg-amber-700 transition-colors"
              >
                <span>Proceed to Prepaid Checkout</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <div className="flex items-start gap-2 rounded-xl bg-stone-50 p-3 text-xs text-slate-600">
                <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  100% Prepaid Only: Orders are confirmed exclusively after verified online payment. Cash on Delivery is not offered.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
