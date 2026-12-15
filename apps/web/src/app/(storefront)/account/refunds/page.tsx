'use client';

import React, { useEffect, useState } from 'react';
import { formatMoney } from '@gcp/shared';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function RefundsPage() {
  const { customer } = useStore();
  const [refunds, setRefunds] = useState<any[]>([]);

  useEffect(() => {
    if (customer) apiRequest('/me/refunds').then(setRefunds).catch(() => undefined);
  }, [customer]);

  return (
    <AccountShell title="Prepaid Refund Tracking">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
        {refunds.length === 0 ? (
          <p className="text-sm text-slate-500">No refunds issued on your account.</p>
        ) : (
          refunds.map((r) => (
            <div key={r.id} className="py-3 border-b border-stone-100 flex flex-wrap justify-between gap-2 text-sm">
              <div>
                <p className="font-mono font-semibold text-slate-900">
                  {r.refundNumber} (Order {r.order?.orderNumber})
                </p>
                <p className="text-xs text-slate-500">
                  {r.reason} • Gateway Ref: {r.gatewayRef || 'Awaiting gateway confirmation'} • Attempt #{r.attemptCount || 1}
                </p>
                {r.failureReason && (
                  <p className="text-xs text-rose-600 mt-0.5">Failure reason: {r.failureReason}</p>
                )}
              </div>
              <div className="text-right">
                <p className="font-bold tabular-nums">{formatMoney(r.amount, r.currencyCode)}</p>
                <span className={`text-xs font-semibold ${r.status === 'PROCESSED' ? 'text-emerald-700' : r.status === 'FAILED' ? 'text-rose-700' : 'text-amber-700'}`}>
                  {r.status}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
