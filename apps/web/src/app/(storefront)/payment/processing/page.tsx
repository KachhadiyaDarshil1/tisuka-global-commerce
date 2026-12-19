'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck, Loader2, XCircle, CheckCircle2, Clock, CreditCard, RefreshCw } from 'lucide-react';
import { formatMoney } from '@gcp/shared';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as any).Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-razorpay-checkout="true"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as any).Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => resolve(Boolean((window as any).Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function ProcessingInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const attemptId = sp.get('attemptId') || '';
  const { refreshCart } = useStore();
  const [statusData, setStatusData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const autoOpenedRef = useRef(false);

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

  const openRazorpayModal = useCallback(async () => {
    const cfg = statusData?.razorpayCheckout;
    if (!cfg || !attemptId) return;
    setBusy(true);
    setError('');
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !(window as any).Razorpay) {
        setError('Unable to load Razorpay Checkout. Please allow checkout.razorpay.com and try again.');
        setBusy(false);
        return;
      }

      const rzp = new (window as any).Razorpay({
        key: cfg.keyId,
        amount: cfg.amountSubunits,
        currency: cfg.currency,
        name: cfg.name || 'Tisuka',
        description: cfg.description || `Prepaid Order (${statusData?.paymentMethod || 'ONLINE'})`,
        order_id: cfg.orderId,
        prefill: cfg.prefill || {},
        theme: { color: '#9f2089' },
        modal: {
          ondismiss: () => {
            setBusy(false);
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          setBusy(true);
          setError('');
          try {
            const verified = await apiRequest('/payments/razorpay/verify', {
              method: 'POST',
              body: JSON.stringify({
                attemptId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            await refreshCart();
            if (verified?.orderNumber) {
              router.replace(`/payment/success?orderNumber=${verified.orderNumber}`);
            } else {
              await pollStatus();
            }
          } catch (err: any) {
            setError(err?.message || 'Razorpay verification failed. Please retry or check your order status.');
          } finally {
            setBusy(false);
          }
        },
      });

      rzp.on('payment.failed', (resp: any) => {
        setBusy(false);
        const desc = resp?.error?.description || resp?.error?.reason || 'Prepaid authorization was declined';
        setError(`Payment declined: ${desc}`);
      });

      rzp.open();
    } catch (err: any) {
      setError(err?.message || 'Could not launch Razorpay Checkout.');
      setBusy(false);
    }
  }, [attemptId, pollStatus, refreshCart, router, statusData]);

  useEffect(() => {
    if (
      statusData?.razorpayCheckout &&
      !autoOpenedRef.current &&
      statusData.status !== 'VERIFIED' &&
      statusData.status !== 'FAILED' &&
      statusData.status !== 'EXPIRED'
    ) {
      autoOpenedRef.current = true;
      void openRazorpayModal();
    }
  }, [openRazorpayModal, statusData]);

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
          {statusData?.razorpayCheckout && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={openRazorpayModal}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#9f2089] py-3.5 text-sm font-semibold text-white hover:bg-[#821870] disabled:opacity-50"
              >
                <CreditCard className="h-4 w-4" />
                <span>{busy ? 'Opening Razorpay Checkout...' : 'Pay Now with Razorpay'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => pollStatus()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh Verification Status</span>
              </button>
            </>
          )}

          {statusData?.sandboxAllowed === true && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => dispatchSandboxWebhook('payment.captured')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Authorize Prepaid Payment (Sandbox Webhook)</span>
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
            </>
          )}

          {!statusData?.razorpayCheckout && statusData && statusData.sandboxAllowed !== true && (
            <button
              type="button"
              disabled={busy}
              onClick={() => pollStatus()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Check Prepaid Payment Status</span>
            </button>
          )}

          <Link
            href="/checkout"
            className="block w-full rounded-xl border border-stone-200 py-2.5 text-xs font-medium text-slate-600 hover:bg-stone-50"
          >
            Change Payment Method / Return to Checkout
          </Link>
        </div>

        <p className="text-[11px] text-slate-400">
          Browser confirmation is never trusted. Orders are confirmed exclusively after server-side Razorpay HMAC-SHA256 signature & API payment capture verification and atomic stock allocation.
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
