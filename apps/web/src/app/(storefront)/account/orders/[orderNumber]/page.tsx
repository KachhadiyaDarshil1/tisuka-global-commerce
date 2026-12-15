'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { formatMoney } from '@gcp/shared';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function OrderDetailPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const { customer, showToast } = useStore();
  const [order, setOrder] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const load = () => {
    if (customer && orderNumber) {
      apiRequest(`/me/orders/${orderNumber}`).then(setOrder).catch(() => undefined);
    }
  };
  useEffect(load, [customer, orderNumber]);

  const handleCancel = async () => {
    setCancelError('');
    setCancelling(true);
    try {
      const res = await apiRequest(`/me/orders/${orderNumber}/cancel`, {
        method: 'POST',
        body: JSON.stringify({
          reason: cancelReason.trim() || 'Customer requested cancellation before dispatch',
        }),
      });
      setCancelReason('');
      showToast(
        res?.status === 'CANCELLATION_REQUESTED'
          ? 'Cancellation request sent for operations review'
          : 'Order cancelled and prepaid refund initiated',
      );
      load();
    } catch (err: any) {
      setCancelError(err?.message || 'Unable to cancel order.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <AccountShell title={`Order ${orderNumber}`}>
      {!order ? (
        <p className="text-sm text-slate-500">Loading order...</p>
      ) : (
        <div className="space-y-6">
          {cancelError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 font-medium">
              {cancelError}
            </div>
          )}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 flex flex-wrap justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">Status</p>
              <p className="font-bold text-slate-900">{order.status}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Payment</p>
              <p className="font-semibold text-emerald-700">
                {order.paymentStatus} ({order.paymentType} • {order.paymentMethod})
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Invoice</p>
              <p className="font-mono font-semibold">{order.invoiceNumber}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const inv = await apiRequest(`/me/orders/${orderNumber}/invoice`);
                  const blob = new Blob([JSON.stringify(inv, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${inv.invoiceNumber || orderNumber}.json`;
                  a.click();
                  showToast('Tax invoice downloaded');
                }}
                className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold hover:bg-stone-50"
              >
                Download Tax Invoice
              </button>
              {order.shipments?.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const trk = order.shipments[0].trackingNumber;
                    const label = await apiRequest(`/orders/${orderNumber}/label/${trk}`);
                    const blob = new Blob([JSON.stringify(label, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `AWB-${trk}.json`;
                    a.click();
                    showToast('Shipping label manifest downloaded');
                  }}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold hover:bg-stone-50"
                >
                  Download Shipping Label
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold hover:bg-stone-50"
              >
                Print View
              </button>
            </div>
          </div>

          {order.cancellationEligibility && (
            <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <h2 className="font-semibold text-sm text-slate-900">Pre-Dispatch Cancellation Eligibility</h2>
                <span className={`rounded-full px-2.5 py-0.5 font-semibold ${order.cancellationEligibility.eligible ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-slate-700'}`}>
                  {order.cancellationEligibility.mode}
                </span>
              </div>
              <p className="text-slate-600">{order.cancellationEligibility.reason}</p>
              {order.cancellation && (
                <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900">
                  Cancellation Status: <strong>{order.cancellation.status}</strong> — {order.cancellation.reason}
                  {order.cancellation.reviewNote ? ` (Note: ${order.cancellation.reviewNote})` : ''}
                </p>
              )}
              {order.cancellationEligibility.eligible && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <input
                    placeholder="Reason for pre-dispatch cancellation..."
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="flex-1 min-w-[200px] rounded-lg border border-stone-300 px-3 py-2"
                  />
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={handleCancel}
                    className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 font-semibold text-rose-700 disabled:opacity-50"
                  >
                    {cancelling
                      ? 'Submitting...'
                      : order.cancellationEligibility.mode === 'PRE_DISPATCH_APPROVAL'
                        ? 'Request Cancellation Approval'
                        : 'Cancel Order & Initiate Refund'}
                  </button>
                </div>
              )}
            </div>
          )}

          {order.statusHistory?.length > 0 && (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-2 text-xs">
              <h2 className="font-semibold text-sm text-slate-900">Order Fulfillment History</h2>
              {order.statusHistory.map((h: any) => (
                <div key={h.id} className="flex justify-between py-1.5 border-b border-stone-100 last:border-0">
                  <span><strong>{h.status}</strong>{h.comment ? ` — ${h.comment}` : ''}</span>
                  <span className="text-slate-400">{new Date(h.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
            <h2 className="font-semibold text-slate-900">Items</h2>
            {order.items.map((it: any) => (
              <div key={it.id} className="flex justify-between text-sm py-2 border-b border-stone-100 last:border-0">
                <span>{it.productName} ({it.sku}) × {it.quantity}</span>
                <span className="font-semibold tabular-nums">
                  {formatMoney(it.totalAmount, order.currencyCode)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </AccountShell>
  );
}
