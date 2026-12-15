'use client';

import React, { useState } from 'react';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function ContactClient() {
  const { showToast } = useStore();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/contact', { method: 'POST', body: JSON.stringify(form) });
    setSent(true);
    setForm({ name: '', email: '', subject: '', message: '' });
    showToast('Inquiry received by Tisuka Concierge');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 grid md:grid-cols-2 gap-10">
      <div className="space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">Global Concierge</p>
        <h1 className="font-editorial text-4xl font-bold text-slate-900">Contact Us</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Reach our single-seller customer care and fulfillment specialists for order tracking, prepaid payment assistance, corporate gifting, or warranty claims.
        </p>
        <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-2 text-sm">
          <p><strong>Email:</strong> concierge@aureliaglobal.com</p>
          <p><strong>Helpline:</strong> +91 80 4568 9200</p>
          <p><strong>Flagship Hub:</strong> Indiranagar Logistics Park, Bengaluru 560038, India</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="rounded-3xl border border-stone-200 bg-white p-7 space-y-4 shadow-sm">
        {sent && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
            Thank you! Your message has been logged in our CRM support queue.
          </div>
        )}
        <input required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm" />
        <input type="email" required placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm" />
        <input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm" />
        <textarea required rows={4} placeholder="Your message..." value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm" />
        <button className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-amber-700">
          Send Message
        </button>
      </form>
    </div>
  );
}
