'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatMoney } from '@gcp/shared';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function CustomerDashboardPage() {
  const { customer } = useStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [notifs, setNotifs] = useState<any[]>([]);

  useEffect(() => {
    if (!customer) return;
    apiRequest('/me/orders').then(setOrders).catch(() => undefined);
    apiRequest('/me/notifications').then(setNotifs).catch(() => undefined);
  }, [customer]);

  return (
    <AccountShell title="Customer Dashboard">
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs text-slate-500">Total Prepaid Orders</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{orders.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs text-slate-500">Loyalty Points</p>
          <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">
            {customer?.loyaltyAccount?.pointsBalance || 0}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs text-slate-500">Unread Alerts</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {notifs.filter((n) => !n.readAt).length}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="font-semibold text-slate-900">Recent Orders</h2>
          <Link href="/account/orders" className="text-xs font-semibold text-amber-700 hover:underline">
            View All →
          </Link>
        </div>
        {orders.length === 0 ? (
          <p className="text-sm text-slate-500">You have not placed any orders yet.</p>
        ) : (
          <div className="divide-y divide-stone-100">
            {orders.slice(0, 5).map((o) => (
              <div key={o.id} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <Link href={`/account/orders/${o.orderNumber}`} className="font-mono font-semibold text-slate-900 hover:underline">
                    {o.orderNumber}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {new Date(o.placedAt).toLocaleDateString()} • {o.status}
                  </p>
                </div>
                <span className="font-bold tabular-nums">
                  {formatMoney(o.totalAmount, o.currencyCode)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </AccountShell>
  );
}
