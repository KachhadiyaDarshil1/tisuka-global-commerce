'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

function LoginInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const redirect = sp.get('redirect') || '/account';
  const { refreshCustomer, refreshCart, showToast } = useStore();

  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpTarget, setOtpTarget] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('gcp_customer_jwt', data.accessToken);
      await refreshCustomer();
      await refreshCart();
      showToast('Welcome back!');
      router.push(redirect);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async () => {
    setError('');
    if (!otpTarget.trim()) return;
    const res = await apiRequest('/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ target: otpTarget.trim(), purpose: 'LOGIN_OTP' }),
    });
    setOtpSent(true);
    if (res.devOtpPreview) setDevOtp(res.devOtpPreview);
    showToast('Login OTP dispatched');
  };

  const handleOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await apiRequest('/auth/login-otp', {
        method: 'POST',
        body: JSON.stringify({ target: otpTarget.trim(), code: otpCode.trim() }),
      });
      localStorage.setItem('gcp_customer_jwt', data.accessToken);
      await refreshCustomer();
      await refreshCart();
      showToast('Signed in via OTP');
      router.push(redirect);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm space-y-6">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-slate-900">Sign In</h1>
          <p className="mt-1 text-sm text-slate-600">
            Access your orders, prepaid invoices, and saved addresses.
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('password')}
            className={`rounded-lg py-2 ${mode === 'password' ? 'bg-white shadow text-slate-900' : 'text-slate-600'}`}
          >
            Password Login
          </button>
          <button
            type="button"
            onClick={() => setMode('otp')}
            className={`rounded-lg py-2 ${mode === 'otp' ? 'bg-white shadow text-slate-900' : 'text-slate-600'}`}
          >
            OTP Sign In
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        {mode === 'password' ? (
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              disabled={busy}
              className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {busy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleOtpLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email or Phone</label>
              <div className="flex gap-2">
                <input
                  required
                  value={otpTarget}
                  onChange={(e) => setOtpTarget(e.target.value)}
                  className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                  placeholder="customer@example.com"
                />
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-stone-50"
                >
                  Send OTP
                </button>
              </div>
            </div>
            {devOtp && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900">
                Dev OTP Preview: <strong className="font-mono">{devOtp}</strong>
              </div>
            )}
            {otpSent && (
              <>
                <input
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="6-digit OTP code"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono tracking-widest"
                />
                <button
                  disabled={busy}
                  className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  {busy ? 'Verifying...' : 'Verify & Sign In'}
                </button>
              </>
            )}
          </form>
        )}

        <div className="flex items-center justify-between text-xs text-slate-600">
          <Link href="/forgot-password" className="hover:underline">Forgot password?</Link>
          <Link href="/register" className="font-semibold text-amber-700 hover:underline">Create Account →</Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center">Loading...</div>}>
      <LoginInner />
    </Suspense>
  );
}
