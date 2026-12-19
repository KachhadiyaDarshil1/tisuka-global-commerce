'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

function RegisterInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const redirect = sp.get('redirect') || '/account';
  const { country, currency, refreshCustomer, refreshCart, showToast } = useStore();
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
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          password: form.password,
          preferredCountry: country,
          preferredCurrency: currency,
        }),
      });

      if (res?.devOtpPreview) {
        sessionStorage.setItem('gcp_dev_otp', res.devOtpPreview);
      }

      if (res?.accessToken) {
        localStorage.setItem('gcp_customer_jwt', res.accessToken);
        await refreshCustomer();
        await refreshCart();
        showToast('Account created & signed in!');
        router.push(redirect);
        return;
      }

      if (res?.deliveryConfigured || res?.devOtpPreview) {
        showToast('Account created! Please verify your email OTP.');
        router.push(
          `/verify-otp?target=${encodeURIComponent(form.email.trim())}&redirect=${encodeURIComponent(redirect)}`,
        );
        return;
      }

      // Fallback auto sign-in if session wasn't attached directly
      const loginData = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: form.email.trim(), password: form.password }),
      });
      if (loginData?.accessToken) {
        localStorage.setItem('gcp_customer_jwt', loginData.accessToken);
        await refreshCustomer();
        await refreshCart();
      }
      showToast('Account created & signed in!');
      router.push(redirect);
    } catch (err: any) {
      setError(err?.message || 'Unable to create account right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-14">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Create Account</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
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
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
            />
            <input
              required
              placeholder="Last Name"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
            />
          </div>
          <input
            type="email"
            required
            placeholder="Email Address"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
          />
          <input
            type="tel"
            placeholder="Phone (optional, e.g. +919876543210)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (min 8 characters)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#9f2089] focus:outline-none"
          />
          <button
            disabled={busy}
            className="w-full rounded-xl bg-[#9f2089] py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>
        <p className="text-xs text-center text-slate-600">
          Already registered?{' '}
          <Link
            href={redirect && redirect !== '/account' ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login'}
            className="font-semibold text-[#9f2089] hover:underline"
          >
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-sm text-slate-500">Loading...</div>}>
      <RegisterInner />
    </Suspense>
  );
}
