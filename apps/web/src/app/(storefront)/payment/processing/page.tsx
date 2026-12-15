'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck, Loader2, XCircle, CheckCircle2, Clock } from 'lucide-react';
import { formatMoney } from '@gcp/shared';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

function ProcessingInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const attemptId = sp.get('attemptId') || '';
  const { refreshCart } = useStore();
  const [statusData, setStatusData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pollStatus = useCallback(async () => {
    if (!attemptId) return;
    try {
      const s = await apiRequest(`/payments/attempts/${attemptId}/status`);
      setStatusData(s);
      if (s.status === 'VERIFIED' && s.orderNumber) {
        await refreshCart();
        router.replace(`/payment/success?orderNumber=${s.orderNumber}`);
      } else if (s.status === 'FAILED' || s.status === 'EXPIRED') {
        router.replace(
          `/payment/failed?attemptId=${attemptId}&reason=${encodeURIComponent(
            s.failureReason || 'Prepaid authorization failed or expired',
          )}`,
        );
      }
    } catch (err: any) {
      setError(err.message);
    }
  }, [attemptId, refreshCart, router]);

  useEffect(() => {
    pollStatus();
    const timer = setInterval(pollStatus, 3000);
    return () => clearInterval(timer);
  }, [pollStatus]);

  const dispatchSandboxWebhook = async (
    event: 'payment.captured' | 'payment.pending' | 'payment.failed',
  ) => {
    setBusy(true);
    setError('');
    try {
      await apiRequest('/payments/sandbox/callback', {
        method: 'POST',
        body: JSON.stringify({
          attemptId,
          event,
          reason:
            event === 'payment.failed'
              ? 'Customer cancelled or bank declined prepaid authorization'
              : undefined,
        }),
      });
      await pollStatus();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-lg space-y-6 text-center">
        <div className="h-14 w-14 rounded-2xl bg-slate-900 text-amber-400 flex items-center justify-center mx-auto">
          {busy ? <Loader2 className="h-7 w-7 animate-spin" /> : <ShieldCheck className="h-7 w-7" />}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
            {statusData?.gatewayCode || 'PREPAID GATEWAY'} • {statusData?.paymentMethod || 'VERIFYING'}
          </p>
          <h1 className="font-editorial text-2xl font-bold text-slate-900 mt-1">
            Server-Verified Prepaid Authorization
          </h1>
          {statusData && (
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {formatMoney(statusData.amount, statusData.currencyCode)}
            </p>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Gateway Ref: <span className="font-mono">{statusData?.gatewayOrderId || attemptId}</span>
          </p>
          {statusData && (
            <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
              <Clock className="h-3.5 w-3.5" /> Server Status: {statusData.status}
            </p>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="space-y-3 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => dispatchSandboxWebhook('payment.captured')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Authorize Prepaid Payment (Gateway Webhook)</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => dispatchSandboxWebhook('payment.pending')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
          >
            <Clock className="h-4 w-4" />
            <span>Simulate Gateway Pending Status</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => dispatchSandboxWebhook('payment.failed')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
          >
            <XCircle className="h-4 w-4" />
            <span>Decline / Cancel Payment</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-400">
          Browser confirmation is never trusted. Orders are confirmed exclusively after server-side HMAC-SHA256 webhook verification and atomic stock allocation.
        </p>
      </div>
    </div>
  );
}

export default function PaymentProcessingPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center">Loading payment session...</div>}>
      <ProcessingInner />
    </Suspense>
  );
}
