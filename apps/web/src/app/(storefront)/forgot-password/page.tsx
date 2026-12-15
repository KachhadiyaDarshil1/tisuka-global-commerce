'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { showToast } = useStore();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    if (res.devResetToken) setToken(res.devResetToken);
    setStep('reset');
    showToast('Password reset instructions generated');
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
    showToast('Password updated! Please sign in.');
    router.push('/login');
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm space-y-5">
        <h1 className="font-editorial text-2xl font-bold text-slate-900">Reset Password</h1>
        {step === 'request' ? (
          <form onSubmit={requestReset} className="space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Account email"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
            <button className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white">
              Send Reset Token
            </button>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="space-y-4">
            <input
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Reset token"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
            <button className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white">
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
