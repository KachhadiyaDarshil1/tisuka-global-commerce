'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { showToast } = useStore();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const res = await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      if (res?.requested === false) {
        setInfo(
          res.message ||
            'Email reset delivery is not configured yet. Please contact store support to reset your password.',
        );
        return;
      }
      if (res?.devResetToken) setToken(res.devResetToken);
      setStep('reset');
      showToast('Password reset instructions generated');
    } catch (err: any) {
      setError(err?.message || 'Unable to process reset request.');
    } finally {
      setBusy(false);
    }
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim(), newPassword }),
      });
      showToast('Password updated! Please sign in.');
      router.push('/login');
    } catch (err: any) {
      setError(err?.message || 'Reset token invalid or expired.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <h1 className="text-2xl font-bold text-slate-900">Reset Password</h1>
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}
        {info && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1.5">
            <p>{info}</p>
            <Link href="/contact" className="inline-block font-semibold text-[#9f2089] hover:underline">
              Contact Store Support →
            </Link>
          </div>
        )}
        {step === 'request' ? (
          <form onSubmit={requestReset} className="space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Account email"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
            />
            <button
              disabled={busy}
              className="w-full rounded-xl bg-[#9f2089] py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Requesting...' : 'Send Reset Token'}
            </button>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="space-y-4">
            <input
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Reset token"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-[#9f2089] focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 characters)"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
            />
            <button
              disabled={busy}
              className="w-full rounded-xl bg-[#9f2089] py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
        <div className="text-xs text-center text-slate-600">
          <Link href="/login" className="hover:underline">Back to Sign In</Link>
        </div>
      </div>
    </div>
  );
}
