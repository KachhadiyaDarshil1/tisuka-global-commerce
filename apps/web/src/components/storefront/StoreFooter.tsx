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
      showToast('Subscribed to Tisuka Dispatch');
    } catch (err: any) {
      showToast(err.message || 'Subscription failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-slate-950 text-stone-300 border-t border-slate-800">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center rounded-xl bg-white px-3 py-1.5 shadow-sm">
              <img
                src={bootstrap?.theme?.logoUrl || '/images/tisuka-logo.png'}
                alt={bootstrap?.theme?.brandName || 'Tisuka'}
                className="h-9 w-auto max-w-[170px] object-contain"
              />
            </span>
            <span className="sr-only font-editorial text-xl font-bold text-white">
              {bootstrap?.theme?.brandName || 'Tisuka'}
            </span>
          </div>
          <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
            Tisuka — Crafted For Modern Kitchen. Single-seller flagship store delivering kitchenware, precision appliances, and modern living essentials with 100% prepaid insured global shipping.
          </p>
          <form onSubmit={handleSubscribe} className="flex gap-2 max-w-sm pt-2">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter email for releases"
              className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              disabled={submitting}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 transition-colors"
            >
              {submitting ? '...' : 'Join'}
            </button>
          </form>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
            Shop
          </h3>
          <ul className="space-y-2.5 text-sm">
            {shopLinks.map((l: any) => (
              <li key={l.url}>
                <Link href={l.url} className="hover:text-white transition-colors">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
            Customer Care
          </h3>
          <ul className="space-y-2.5 text-sm">
            {supportLinks.map((l: any) => (
              <li key={l.url}>
                <Link href={l.url} className="hover:text-white transition-colors">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
            Policies & Trust
          </h3>
          <ul className="space-y-2.5 text-sm">
            {legalLinks.map((l: any) => (
              <li key={l.url}>
                <Link href={l.url} className="hover:text-white transition-colors">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-400" />
            <span>
              100% Prepaid Encrypted Checkout (UPI, Cards, NetBanking, Wallets, Apple Pay, Google Pay, PayPal)
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <ShieldCheck className="h-4 w-4" /> Verified Single-Seller Store
            </span>
            <Link href="/admin" className="text-slate-500 hover:text-slate-300">
              Owner Admin Portal
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
