'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, Lock } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiRequest } from '@/lib/api';

export function StoreFooter() {
  const { bootstrap, country, showToast } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const shopLinks = bootstrap?.menus?.FOOTER_SHOP || [
    { label: 'All Products', url: '/products' },
    { label: 'Categories', url: '/categories' },
    { label: 'Brands', url: '/brands' },
  ];
  const supportLinks = bootstrap?.menus?.FOOTER_SUPPORT || [
    { label: 'Track Order', url: '/track-order' },
    { label: 'FAQ', url: '/faq' },
    { label: 'Contact Us', url: '/contact' },
    { label: 'About Us', url: '/about' },
  ];
  const legalLinks = bootstrap?.menus?.FOOTER_LEGAL || [
    { label: 'Shipping Policy', url: '/shipping-policy' },
    { label: 'Return Policy', url: '/return-policy' },
    { label: 'Refund Policy', url: '/refund-policy' },
    { label: 'Privacy Policy', url: '/privacy-policy' },
    { label: 'Terms & Conditions', url: '/terms' },
    { label: 'Cookie Policy', url: '/cookie-policy' },
  ];

  const brandName = bootstrap?.theme?.brandName || 'Tisuka';

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      await apiRequest('/newsletter/subscribe', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), countryCode: country }),
      });
      setEmail('');
      showToast(`Subscribed to ${brandName} updates`);
    } catch (err: any) {
      showToast(err.message || 'Subscription failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-slate-50 text-slate-700 border-t border-slate-200 animate-fade-up">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center gap-3">
            <img
              src={bootstrap?.theme?.logoUrl || '/images/tisuka-logo.png'}
              alt={brandName}
              className="h-9 w-auto max-w-[165px] object-contain"
            />
            <span className="sr-only">{brandName}</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 max-w-sm leading-relaxed">
            {brandName} — Crafted For Modern Kitchen. Single-seller online store with 100% prepaid insured delivery.
          </p>
          <form onSubmit={handleSubscribe} className="flex gap-2 max-w-sm pt-1">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter email for updates"
              className="flex-1 rounded-lg bg-white border border-slate-300 px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:border-[var(--brand-accent,#9f2089)] focus:outline-none"
            />
            <button
              disabled={submitting}
              className="rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:opacity-90"
              style={{ backgroundColor: 'var(--brand-accent, #9f2089)' }}
            >
              {submitting ? '...' : 'Join'}
            </button>
          </form>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3">
            Shop
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm">
            {shopLinks.map((l: any) => (
              <li key={l.url}>
                <Link href={l.url} className="hover:text-slate-950 transition-colors">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3">
            Customer Care
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm">
            {supportLinks.map((l: any) => (
              <li key={l.url}>
                <Link href={l.url} className="hover:text-slate-950 transition-colors">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3">
            Policies
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm">
            {legalLinks.map((l: any) => (
              <li key={l.url}>
                <Link href={l.url} className="hover:text-slate-950 transition-colors">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span>
              100% Prepaid Encrypted Checkout (UPI, Cards, NetBanking, Wallets, Apple Pay, Google Pay, PayPal)
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <ShieldCheck className="h-3.5 w-3.5" /> Verified Single-Seller Store
            </span>
            <Link href="/admin" className="text-slate-500 hover:text-slate-900">
              Admin Panel
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
