'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PackageSearch, Truck } from 'lucide-react';
import { apiRequest } from '@/lib/api';

function TrackInner() {
  const sp = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(sp.get('orderNumber') || '');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  const handleTrack = async (num = orderNumber) => {
    if (!num.trim()) return;
    setError('');
    try {
      const data = await apiRequest(`/orders/track?orderNumber=${encodeURIComponent(num.trim())}`);
      setResult(data);
    } catch (err: any) {
      setResult(null);
      setError(err.message);
    }
  };

  useEffect(() => {
    const initial = sp.get('orderNumber');
    if (initial) handleTrack(initial);
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 space-y-8">
      <div className="text-center space-y-2">
        <PackageSearch className="h-10 w-10 text-amber-700 mx-auto" />
        <h1 className="font-editorial text-3xl font-bold text-slate-900">
          Track Your Order
        </h1>
        <p className="text-sm text-slate-600">
          Enter your Tisuka order number (e.g. ORD-2026-XXXXXX) for live fulfillment and courier updates.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleTrack();
        }}
        className="flex gap-2 max-w-lg mx-auto"
      >
        <input
          type="text"
          required
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="ORD-2026-..."
          className="flex-1 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-mono"
        />
        <button className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white">
          Track
        </button>
      </form>

      {error && (
        <p className="text-center text-sm text-rose-600">{error}</p>
      )}

      {result && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-6">
          <div className="flex flex-wrap justify-between gap-4 border-b border-stone-100 pb-4">
            <div>
              <p className="text-xs text-slate-500">Order Number</p>
              <p className="font-mono font-bold text-slate-900">{result.orderNumber}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Current Status</p>
              <p className="font-semibold text-amber-700">{result.status}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Payment</p>
              <p className="font-semibold text-emerald-700">{result.paymentStatus} ({result.paymentType})</p>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-semibold text-sm text-slate-900">Order Timeline</h2>
            {(result.statusHistory || []).map((ev: any) => (
              <div key={ev.id} className="flex items-start gap-3 text-sm">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-600 mt-1.5" />
                <div>
                  <p className="font-semibold text-slate-900">{ev.status}</p>
                  <p className="text-slate-600 text-xs">{ev.comment}</p>
                  <p className="text-slate-400 text-[11px]">{new Date(ev.createdAt).toLocaleString()}</p>
                </div>
              </div>
            ))}
          </div>

          {result.shipments?.length > 0 && (
            <div className="space-y-2 border-t border-stone-100 pt-4">
              <h2 className="font-semibold text-sm text-slate-900 flex items-center gap-2">
                <Truck className="h-4 w-4 text-amber-700" /> Courier Tracking
              </h2>
              {result.shipments.map((s: any) => (
                <div key={s.id} className="rounded-xl bg-stone-50 p-4 text-sm space-y-2">
                  <p className="font-mono font-semibold">
                    {s.carrierCode} • AWB: {s.trackingNumber} ({s.status})
                  </p>
                  {(s.trackingEvents || []).map((te: any) => (
                    <p key={te.id} className="text-xs text-slate-600">
                      • {te.description} {te.location ? `(${te.location})` : ''}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center">Loading tracker...</div>}>
      <TrackInner />
    </Suspense>
  );
}
