'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function RegisterPage() {
  const router = useRouter();
  const { country, currency, showToast } = useStore();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          preferredCountry: country,
          preferredCurrency: currency,
        }),
      });
      if (res.devOtpPreview) {
        sessionStorage.setItem('gcp_dev_otp', res.devOtpPreview);
      }
      showToast('Account created! Please verify your email OTP.');
      router.push(`/verify-otp?target=${encodeURIComponent(form.email)}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm space-y-6">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-slate-900">Create Account</h1>
          <p className="mt-1 text-sm text-slate-600">
            Join Tisuka and earn 100 welcome loyalty points.
          </p>
        </div>
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              placeholder="First Name"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              className="rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
            <input
              required
              placeholder="Last Name"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              className="rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <input
            type="email"
            required
            placeholder="Email Address"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
          <input
            type="tel"
            placeholder="Phone (e.g. +919876543210)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (min 8 chars)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
          <button
            disabled={busy}
            className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-amber-700"
          >
            {busy ? 'Creating Account...' : 'Register'}
          </button>
        </form>
        <p className="text-xs text-center text-slate-600">
          Already registered? <Link href="/login" className="font-semibold text-amber-700 hover:underline">Sign In</Link>
        </p>
      </div>
    </div>
  );
}
