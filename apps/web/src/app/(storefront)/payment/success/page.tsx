'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, ArrowRight } from 'lucide-react';

function SuccessInner() {
  const sp = useSearchParams();
  const orderNumber = sp.get('orderNumber') || '';

  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="rounded-3xl border border-emerald-200 bg-white p-8 shadow-sm space-y-5">
        <CheckCircle2 className="h-14 w-14 text-emerald-600 mx-auto" />
        <h1 className="font-editorial text-3xl font-bold text-slate-900">
          Prepaid Payment Verified
        </h1>
        <p className="text-sm text-slate-600">
          Thank you! Your order <span className="font-mono font-bold text-slate-900">{orderNumber}</span> has been confirmed, stock has been allocated, and your tax invoice is generated.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            href={`/orders/${orderNumber}/confirmation`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white"
          >
            <span>View Order Confirmation</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/products"
            className="rounded-xl border border-stone-300 px-6 py-3 text-sm font-semibold text-slate-700"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center">Confirming order...</div>}>
      <SuccessInner />
    </Suspense>
  );
}
