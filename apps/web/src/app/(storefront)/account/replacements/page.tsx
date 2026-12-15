'use client';

import React, { useEffect, useState } from 'react';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function ReplacementsPage() {
  const { customer, showToast } = useStore();
  const [replacements, setReplacements] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [orderId, setOrderId] = useState('');
  const [reason, setReason] = useState('');

  const load = () => {
    if (!customer) return;
    apiRequest('/me/returns')
      .then((d) => setReplacements(d.replacements || []))
      .catch(() => undefined);
    apiRequest('/me/orders')
      .then((ords) => {
        setOrders(ords || []);
        if (ords?.length > 0 && !orderId) setOrderId(ords[0].id);
      })
      .catch(() => undefined);
  };
  useEffect(load, [customer]);

  return (
    <AccountShell title="Replacement Requests">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!orderId) return;
          await apiRequest('/me/replacements', {
            method: 'POST',
            body: JSON.stringify({ orderId, reason }),
          });
          setReason('');
          showToast('Replacement request submitted');
          load();
        }}
        className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3"
      >
        <h2 className="font-semibold text-slate-900">Request a Replacement</h2>
        {orders.length === 0 ? (
          <p className="text-sm text-slate-500">No eligible orders found.</p>
        ) : (
          <>
            <select value={orderId} onChange={(e) => setOrderId(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm">
              {orders.map((o) => (
                <option key={o.id} value={o.id}>{o.orderNumber} ({o.status})</option>
              ))}
            </select>
            <textarea required placeholder="Reason for replacement (e.g., damaged outer casing, wrong size)..." value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
            <button className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">Submit Replacement</button>
          </>
        )}
      </form>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
        <h2 className="font-semibold text-slate-900">Replacement History</h2>
        {replacements.length === 0 ? (
          <p className="text-sm text-slate-500">No replacement requests submitted.</p>
        ) : (
          replacements.map((r) => (
            <div key={r.id} className="py-3 border-b border-stone-100 flex justify-between text-sm">
              <span>Order {r.order?.orderNumber} — {r.reason}</span>
              <span className="font-semibold text-amber-700">{r.status}</span>
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
