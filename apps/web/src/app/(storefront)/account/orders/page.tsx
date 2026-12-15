'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatMoney } from '@gcp/shared';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function MyOrdersPage() {
  const { customer } = useStore();
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    if (customer) apiRequest('/me/orders').then(setOrders).catch(() => undefined);
  }, [customer]);

  return (
    <AccountShell title="My Prepaid Orders">
      <div className="space-y-4">
        {orders.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">No orders placed yet.</p>
          </div>
        ) : (
          orders.map((o) => (
            <div key={o.id} className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
                <div>
                  <Link href={`/account/orders/${o.orderNumber}`} className="font-mono font-bold text-slate-900 hover:underline">
                    {o.orderNumber}
                  </Link>
                  <p className="text-xs text-slate-500">
                    Placed {new Date(o.placedAt).toLocaleString()} • {o.paymentMethod} ({o.paymentType})
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-900 tabular-nums">
                    {formatMoney(o.totalAmount, o.currencyCode)}
                  </p>
                  <span className="inline-block rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                    {o.status}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                {(o.items || []).map((it: any) => (
                  <span key={it.id} className="rounded-lg bg-stone-50 px-2.5 py-1">
                    {it.productName} × {it.quantity}
                  </span>
                ))}
              </div>
              <div className="flex gap-4 text-xs font-semibold pt-1">
                <Link href={`/account/orders/${o.orderNumber}`} className="text-amber-700 hover:underline">
                  Order Details & Invoice →
                </Link>
                <Link href={`/track-order?orderNumber=${o.orderNumber}`} className="text-slate-700 hover:underline">
                  Track Shipment
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
