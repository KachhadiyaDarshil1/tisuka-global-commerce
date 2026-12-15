'use client';

import React, { useEffect, useState } from 'react';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function AddressesPage() {
  const { customer, country, showToast } = useStore();
  const [addresses, setAddresses] = useState<any[]>([]);
  const [form, setForm] = useState({
    label: 'Home',
    fullName: '',
    phone: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '',
    countryCode: country,
    isDefault: true,
  });

  const load = () => {
    if (!customer) return;
    apiRequest('/me/addresses').then(setAddresses).catch(() => undefined);
  };

  useEffect(load, [customer]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/me/addresses', { method: 'POST', body: JSON.stringify(form) });
    setForm({ ...form, fullName: '', addressLine1: '', city: '', state: '', postalCode: '' });
    showToast('Address saved');
    load();
  };

  return (
    <AccountShell title="Address Book">
      <div className="grid sm:grid-cols-2 gap-4">
        {addresses.map((a) => (
          <div key={a.id} className="rounded-2xl border border-stone-200 bg-white p-5 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-semibold text-slate-900">{a.label}</span>
              {a.isDefault && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  Default
                </span>
              )}
            </div>
            <p className="text-sm font-medium">{a.fullName}</p>
            <p className="text-xs text-slate-600">
              {a.addressLine1}, {a.city}, {a.state} {a.postalCode}, {a.countryCode}
            </p>
            <p className="text-xs text-slate-500">{a.phone}</p>
            <button
              type="button"
              onClick={async () => {
                await apiRequest(`/me/addresses/${a.id}`, { method: 'DELETE' });
                showToast('Address deleted');
                load();
              }}
              className="text-xs text-rose-600 hover:underline pt-1"
            >
              Delete
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={handleAdd} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
        <h2 className="font-semibold text-slate-900">Add New Address</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <input required placeholder="Label (Home / Office)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <input required placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <input required placeholder="Address Line 1" value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <input required placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <input required placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <input required placeholder="Postal / PIN" value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <input required placeholder="Country Code (IN, US...)" value={form.countryCode} onChange={(e) => setForm({ ...form, countryCode: e.target.value.toUpperCase() })} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
        </div>
        <button className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">
          Save Address
        </button>
      </form>
    </AccountShell>
  );
}
