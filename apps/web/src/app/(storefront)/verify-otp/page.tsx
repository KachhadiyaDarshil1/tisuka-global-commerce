'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

function VerifyOtpInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const redirect = sp.get('redirect') || '/login';
  const { showToast } = useStore();
  const [target, setTarget] = useState(sp.get('target') || '');
  const [code, setCode] = useState('');
  const [devPreview, setDevPreview] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem('gcp_dev_otp');
    if (saved) setDevPreview(saved);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setBusy(true);
    try {
      await apiRequest('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ target: target.trim(), code: code.trim(), purpose: 'REGISTER' }),
      });
      sessionStorage.removeItem('gcp_dev_otp');
      showToast('Verification complete! Please sign in.');
      router.push(redirect === '/account' ? '/login' : `/login?redirect=${encodeURIComponent(redirect)}`);
    } catch (err: any) {
      setError(err?.message || 'OTP verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setInfoMsg('');
    if (!target.trim()) {
      setError('Enter your email or mobile number first.');
      return;
    }
    setResending(true);
    try {
      const res = await apiRequest('/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ target: target.trim(), purpose: 'REGISTER' }),
      });
      if (res?.sent === false) {
        setInfoMsg(
          res.message ||
            'Email/SMS OTP delivery is not configured yet. You can sign in directly with Email & Password.',
        );
        return;
      }
      if (res?.devOtpPreview) setDevPreview(res.devOtpPreview);
      showToast('Fresh OTP dispatched');
    } catch (err: any) {
      setError(err?.message || 'Unable to resend OTP.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <h1 className="text-2xl font-bold text-slate-900">OTP Verification</h1>
        <p className="text-xs sm:text-sm text-slate-600">
          Enter the 6-digit verification code sent to your email or mobile.
        </p>
        {devPreview && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            Dev/Staging OTP Preview: <strong className="font-mono">{devPreview}</strong>
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}
        {infoMsg && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-2">
            <p>{infoMsg}</p>
            <Link href="/login" className="inline-block font-semibold text-[#9f2089] hover:underline">
              Sign In with Password →
            </Link>
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            required
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Email or Phone"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
          />
          <input
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6-digit OTP"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono tracking-widest focus:border-[#9f2089] focus:outline-none"
          />
          <button
            disabled={busy}
            className="w-full rounded-xl bg-[#9f2089] py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'Verifying...' : 'Verify Code'}
          </button>
        </form>
        <div className="flex items-center justify-between text-xs text-slate-600">
          <button
            type="button"
            disabled={resending}
            onClick={handleResend}
            className="font-semibold text-[#9f2089] hover:underline disabled:opacity-50"
          >
            {resending ? 'Sending...' : 'Resend OTP'}
          </button>
          <Link href="/login" className="hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-sm text-slate-500">Loading...</div>}>
      <VerifyOtpInner />
    </Suspense>
  );
}
