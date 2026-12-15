'use client';

import React, { useEffect, useState } from 'react';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function ReturnsPage() {
  const { customer, showToast } = useStore();
  const [data, setData] = useState<any>({ returns: [], reasons: [] });
  const [orders, setOrders] = useState<any[]>([]);
  const [orderId, setOrderId] = useState('');
  const [reasonCode, setReasonCode] = useState('DEFECTIVE');
  const [notes, setNotes] = useState('');

  const load = () => {
    if (!customer) return;
    apiRequest('/me/returns').then(setData).catch(() => undefined);
    apiRequest('/me/orders').then(setOrders).catch(() => undefined);
  };
  useEffect(load, [customer]);

  const deliveredOrders = orders.filter((o) => o.status === 'DELIVERED');

  return (
    <AccountShell title="Return Requests">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
        <h2 className="font-semibold text-slate-900">Submit a Return Request</h2>
        {deliveredOrders.length === 0 ? (
          <p className="text-sm text-slate-500">Only delivered prepaid orders are eligible for returns.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ord = deliveredOrders.find((o) => o.id === orderId) || deliveredOrders[0];
              await apiRequest('/me/returns', {
                method: 'POST',
                body: JSON.stringify({
                  orderId: ord.id,
                  reasonCode,
                  notes,
                  items: ord.items.map((it: any) => ({ orderItemId: it.id, quantity: it.quantity })),
                }),
              });
              setNotes('');
              showToast('Return request submitted');
              load();
            }}
            className="space-y-3"
          >
            <select value={orderId} onChange={(e) => setOrderId(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm">
              {deliveredOrders.map((o) => (
                <option key={o.id} value={o.id}>{o.orderNumber}</option>
              ))}
            </select>
            <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm">
              {(data.reasons || []).map((r: any) => (
                <option key={r.code} value={r.code}>{r.label}</option>
              ))}
            </select>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Describe issue..." className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
            <button className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">Submit Return</button>
          </form>
        )}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
        <h2 className="font-semibold text-slate-900">Return History</h2>
        {data.returns?.length === 0 ? (
          <p className="text-sm text-slate-500">No return requests found.</p>
        ) : (
          data.returns.map((r: any) => (
            <div key={r.id} className="border-b border-stone-100 py-3 space-y-1 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-semibold text-slate-900">Order {r.order?.orderNumber} • {r.reasonCode}</span>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">{r.status}</span>
              </div>
              {r.returnTrackingNumber && (
                <p className="text-xs text-slate-600">
                  Return Pickup: {r.returnCarrier || 'Assigned Carrier'} • AWB <span className="font-mono">{r.returnTrackingNumber}</span>
                </p>
              )}
              {r.inspectionOutcome && (
                <p className="text-xs text-emerald-800">
                  Warehouse Inspection: <strong>{r.inspectionOutcome}</strong>
                  {r.refundAmount ? ` • Refund Calculated: INR ${Number(r.refundAmount).toLocaleString()}` : ''}
                  {r.inspectionNotes ? ` (${r.inspectionNotes})` : ''}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
