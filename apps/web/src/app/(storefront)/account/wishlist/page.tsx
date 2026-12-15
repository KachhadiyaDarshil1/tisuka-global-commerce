'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function WishlistPage() {
  const { customer, addToCart, showToast } = useStore();
  const [items, setItems] = useState<any[]>([]);

  const load = () => {
    if (customer) apiRequest('/me/wishlist').then(setItems).catch(() => undefined);
  };
  useEffect(load, [customer]);

  return (
    <AccountShell title="My Wishlist">
      {items.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-500">Your wishlist is empty.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((w) => (
            <div key={w.id} className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <img
                src={w.product?.images?.[0]?.url || '/images/products/placeholder.svg'}
                alt={w.product?.name}
                className="w-full aspect-[4/5] object-cover rounded-xl bg-stone-100"
              />
              <Link href={`/products/${w.product?.slug}`} className="font-semibold text-sm text-slate-900 hover:underline block">
                {w.product?.name}
              </Link>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => addToCart(w.productId, undefined, 1)}
                  className="flex-1 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white"
                >
                  Move to Bag
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/me/wishlist/${w.productId}`, { method: 'DELETE' });
                    showToast('Removed from wishlist');
                    load();
                  }}
                  className="rounded-lg border border-stone-300 px-3 py-2 text-xs text-rose-600"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AccountShell>
  );
}
