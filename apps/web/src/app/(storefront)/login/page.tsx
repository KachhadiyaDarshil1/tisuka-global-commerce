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
  const [infoMsg, setInfoMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setBusy(true);
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!data?.accessToken) {
        throw new Error('Login response missing session token.');
      }
      localStorage.setItem('gcp_customer_jwt', data.accessToken);
      await refreshCustomer();
      await refreshCart();
      showToast('Welcome back!');
      router.push(redirect);
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Please check your email and password.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async () => {
    setError('');
    setInfoMsg('');
    if (!otpTarget.trim()) {
      setError('Please enter your registered email or mobile number.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await apiRequest('/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ target: otpTarget.trim(), purpose: 'LOGIN_OTP' }),
      });
      if (res?.sent === false) {
        setOtpSent(false);
        setInfoMsg(
          res.message ||
            'Email/SMS OTP delivery is not configured yet. Please sign in with your Email & Password.',
        );
        return;
      }
      setOtpSent(true);
      if (res?.devOtpPreview) setDevOtp(res.devOtpPreview);
      showToast('OTP sent! Check your email or messages.');
    } catch (err: any) {
      setOtpSent(false);
      setError(err?.message || 'Could not send OTP right now.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setBusy(true);
    try {
      const data = await apiRequest('/auth/login-otp', {
        method: 'POST',
        body: JSON.stringify({ target: otpTarget.trim(), code: otpCode.trim() }),
      });
      if (!data?.accessToken) {
        throw new Error('OTP verification succeeded but session token is missing.');
      }
      localStorage.setItem('gcp_customer_jwt', data.accessToken);
      await refreshCustomer();
      await refreshCart();
      showToast('Signed in via OTP');
      router.push(redirect);
    } catch (err: any) {
      setError(err?.message || 'Invalid or expired OTP code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Sign In</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Access your orders, invoices, and saved addresses on Tisuka.
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('password');
              setError('');
              setInfoMsg('');
            }}
            className={`rounded-lg py-2 transition-colors ${mode === 'password' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}
          >
            Password Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('otp');
              setError('');
              setInfoMsg('');
            }}
            className={`rounded-lg py-2 transition-colors ${mode === 'otp' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}
          >
            OTP Sign In
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        {infoMsg && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-2">
            <p>{infoMsg}</p>
            <button
              type="button"
              onClick={() => {
                setMode('password');
                if (otpTarget.includes('@')) setEmail(otpTarget.trim());
                setInfoMsg('');
              }}
              className="font-semibold text-[#9f2089] hover:underline"
            >
              Switch to Password Login →
            </button>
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
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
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
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
                placeholder="Enter your password"
              />
            </div>
            <button
              disabled={busy}
              className="w-full rounded-xl bg-[#9f2089] py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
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
                  className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
                  placeholder="you@example.com or +91..."
                />
                <button
                  type="button"
                  disabled={otpBusy}
                  onClick={handleRequestOtp}
                  className="shrink-0 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  {otpBusy ? 'Sending...' : otpSent ? 'Resend' : 'Send OTP'}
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
                  placeholder="Enter 6-digit OTP"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono tracking-widest focus:border-[#9f2089] focus:outline-none"
                />
                <button
                  disabled={busy}
                  className="w-full rounded-xl bg-[#9f2089] py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? 'Verifying...' : 'Verify & Sign In'}
                </button>
              </>
            )}
          </form>
        )}

        <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
          <Link href="/forgot-password" className="hover:underline">Forgot password?</Link>
          <Link
            href={redirect && redirect !== '/account' ? `/register?redirect=${encodeURIComponent(redirect)}` : '/register'}
            className="font-semibold text-[#9f2089] hover:underline"
          >
            Create Account →
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-sm text-slate-500">Loading...</div>}>
      <LoginInner />
    </Suspense>
  );
}
