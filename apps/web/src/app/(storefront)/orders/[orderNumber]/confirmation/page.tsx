'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, FileText } from 'lucide-react';
import { formatMoney } from '@gcp/shared';
import { apiRequest } from '@/lib/api';

export default function OrderConfirmationPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const [order, setOrder] = useState<any>(null);

  useEffect(() => {
    if (orderNumber) {
      apiRequest(`/me/orders/${orderNumber}`)
        .then(setOrder)
        .catch(() => apiRequest(`/orders/track?orderNumber=${orderNumber}`).then(setOrder).catch(() => undefined));
    }
  }, [orderNumber]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="rounded-3xl border border-stone-200 bg-white p-8 space-y-6">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-9 w-9 text-emerald-600" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              100% Prepaid Order Confirmed
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900">
              Order {orderNumber}
            </h1>
          </div>
        </div>

        {order && (
          <>
            <div className="grid sm:grid-cols-3 gap-4 rounded-2xl bg-stone-50 p-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Order Status</p>
                <p className="font-semibold text-slate-900">{order.status}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Payment</p>
                <p className="font-semibold text-emerald-700">
                  {order.paymentStatus} ({order.paymentType})
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Paid</p>
                <p className="font-bold text-slate-900 tabular-nums">
                  {formatMoney(order.totalAmount, order.currencyCode)}
                </p>
              </div>
            </div>

            {order.invoiceNumber && (
              <div className="flex items-center justify-between rounded-xl border border-stone-200 p-4 text-sm">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-amber-700" />
                  <span>Tax Invoice: <strong className="font-mono">{order.invoiceNumber}</strong></span>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="text-xs font-semibold text-amber-700 hover:underline"
                >
                  Print / Save PDF
                </button>
              </div>
            )}

            <div className="divide-y divide-stone-100">
              {(order.items || []).map((it: any, idx: number) => (
                <div key={idx} className="py-3 flex justify-between text-sm">
                  <span>
                    {it.productName} {it.variantTitle ? `(${it.variantTitle})` : ''} × {it.quantity}
                  </span>
                  {it.totalAmount && (
                    <span className="font-semibold tabular-nums">
                      {formatMoney(it.totalAmount, order.currencyCode)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        <div className="flex gap-3 pt-2">
          <Link href={`/track-order?orderNumber=${orderNumber}`} className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">
            Track Shipment
          </Link>
          <Link href="/account/orders" className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold">
            View My Orders
          </Link>
        </div>
      </div>
    </div>
  );
}
