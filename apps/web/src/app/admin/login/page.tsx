'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, Lock } from 'lucide-react';
import { apiRequest } from '@/lib/api';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('owner@aureliaglobal.com');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest('/admin/auth/login', {
        method: 'POST',
        isAdmin: true,
        body: JSON.stringify({
          email,
          password,
          ...(mfaRequired ? { totpCode } : {}),
        }),
      });
      if (res.mfaRequired) {
        setMfaRequired(true);
        setBusy(false);
        return;
      }
      localStorage.setItem('gcp_admin_jwt', res.accessToken);
      router.push('/admin');
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="max-w-md w-full rounded-3xl bg-slate-900 border border-slate-800 p-8 space-y-6 text-slate-100 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-amber-600 text-white flex items-center justify-center">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
              Enterprise Control Plane
            </p>
            <h1 className="font-editorial text-2xl font-bold text-white">
              Super Admin Sign In
            </h1>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-950/70 border border-rose-800 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Admin Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          {mfaRequired && (
            <div>
              <label className="block text-xs font-semibold text-amber-400 mb-1">
                6-Digit MFA Authenticator Code
              </label>
              <input
                type="text"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl bg-slate-950 border border-amber-600 px-3.5 py-2.5 text-sm text-white font-mono tracking-widest"
              />
            </div>
          )}

          <button
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 py-3 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            <span>{busy ? 'Authenticating...' : mfaRequired ? 'Verify MFA & Enter' : 'Access Super Admin'}</span>
          </button>
        </form>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <Link href="/" className="hover:text-white">← Back to Storefront</Link>
          <span>RBAC & Argon2id Protected</span>
        </div>
      </div>
    </div>
  );
}
