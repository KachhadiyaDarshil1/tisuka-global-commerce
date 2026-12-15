'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

function VerifyOtpInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const { showToast } = useStore();
  const [target, setTarget] = useState(sp.get('target') || '');
  const [code, setCode] = useState('');
  const [devPreview, setDevPreview] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = sessionStorage.getItem('gcp_dev_otp');
    if (saved) setDevPreview(saved);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ target, code, purpose: 'REGISTER' }),
      });
      sessionStorage.removeItem('gcp_dev_otp');
      showToast('Verification complete! Please sign in.');
      router.push('/login');
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm space-y-5">
        <h1 className="font-editorial text-2xl font-bold text-slate-900">OTP Verification</h1>
        <p className="text-sm text-slate-600">Enter the 6-digit verification code sent to your email or mobile.</p>
        {devPreview && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            Dev/Staging OTP Preview: <strong className="font-mono">{devPreview}</strong>
          </div>
        )}
        {error && <p className="text-xs text-rose-600">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            required
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Email or Phone"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
          <input
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6-digit OTP"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono tracking-widest"
          />
          <button className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white">
            Verify Code
          </button>
        </form>
      </div>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center">Loading...</div>}>
      <VerifyOtpInner />
    </Suspense>
  );
}
