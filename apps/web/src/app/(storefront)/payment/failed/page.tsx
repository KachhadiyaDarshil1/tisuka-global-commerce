'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { XCircle, RotateCcw } from 'lucide-react';
import { apiRequest } from '@/lib/api';

function FailedInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const attemptId = sp.get('attemptId') || '';
  const reason = sp.get('reason') || 'Prepaid authorization was not completed.';
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');

  const handleRetrySameAttempt = async () => {
    if (!attemptId) {
      router.push('/checkout');
      return;
    }
    setRetrying(true);
    setError('');
    try {
      const res = await apiRequest(`/payments/attempts/${attemptId}/retry`, {
        method: 'POST',
      });
      router.push(`/payment/processing?attemptId=${res.attempt.id}`);
    } catch (err: any) {
      setError(err.message);
      setRetrying(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="rounded-3xl border border-rose-200 bg-white p-8 shadow-sm space-y-5">
        <XCircle className="h-14 w-14 text-rose-600 mx-auto" />
        <h1 className="font-editorial text-3xl font-bold text-slate-900">
          Payment Not Completed
        </h1>
        <p className="text-sm text-slate-600">{reason}</p>
        <p className="text-xs text-slate-500">
          No order was confirmed and any temporary stock reservation has been released. Your cart remains intact so you can retry safely.
        </p>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <button
            type="button"
            disabled={retrying}
            onClick={handleRetrySameAttempt}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{retrying ? 'Creating Retry Session...' : 'Retry Prepaid Payment'}</span>
          </button>
          <Link
            href="/cart"
            className="rounded-xl border border-stone-300 px-6 py-3 text-sm font-semibold text-slate-700"
          >
            Return to Bag
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function PaymentFailedPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center">Loading...</div>}>
      <FailedInner />
    </Suspense>
  );
}
