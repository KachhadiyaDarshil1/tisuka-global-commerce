'use client';

import React, { useEffect, useState } from 'react';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function ProfilePage() {
  const { customer, refreshCustomer, showToast } = useStore();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);

  useEffect(() => {
    if (!customer) return;
    setFirstName(customer.profile?.firstName || '');
    setLastName(customer.profile?.lastName || '');
    setPhone(customer.phone || '');
    setMarketingOptIn(Boolean(customer.marketingOptIn));
    apiRequest('/me/sessions').then(setSessions).catch(() => undefined);
  }, [customer]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/me', {
      method: 'PATCH',
      body: JSON.stringify({ firstName, lastName, phone, marketingOptIn }),
    });
    await refreshCustomer();
    showToast('Profile updated');
  };

  const handleExport = async () => {
    const data = await apiRequest('/me/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aurelia-account-export.json`;
    a.click();
    showToast('Personal data exported');
  };

  return (
    <AccountShell title="My Profile, Sessions & Privacy">
      <form onSubmit={handleSave} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">First Name</label>
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Last Name</label>
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
            <input
              disabled
              value={customer?.email || ''}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile Phone</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={marketingOptIn}
            onChange={(e) => setMarketingOptIn(e.target.checked)}
          />
          <span>Receive product release dispatches & prepaid member offers</span>
        </label>
        <button className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">
          Save Profile
        </button>
      </form>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
        <h2 className="font-semibold text-slate-900">Active Login Devices & Sessions</h2>
        <div className="divide-y divide-stone-100">
          {sessions.map((s) => (
            <div key={s.id} className="py-3 flex justify-between items-center text-sm">
              <div>
                <p className="font-medium text-slate-900">{s.deviceName || 'Web Session'}</p>
                <p className="text-xs text-slate-500">
                  IP: {s.ipAddress || 'local'} • Signed in {new Date(s.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/me/sessions/${s.id}`, { method: 'DELETE' });
                  setSessions((prev) => prev.filter((x) => x.id !== s.id));
                  showToast('Session revoked');
                }}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold text-slate-900">Privacy & GDPR Data Controls</h2>
          <p className="text-xs text-slate-500">Download a portable JSON archive of your account or request deletion.</p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold"
          >
            Export My Data
          </button>
          <button
            type="button"
            onClick={async () => {
              await apiRequest('/me/delete-request', { method: 'POST' });
              showToast('Account deletion request logged');
            }}
            className="rounded-xl border border-rose-300 px-4 py-2 text-xs font-semibold text-rose-700"
          >
            Request Account Deletion
          </button>
        </div>
      </div>
    </AccountShell>
  );
}
