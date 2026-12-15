'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Lock, ShieldCheck, CreditCard } from 'lucide-react';
import { formatMoney } from '@gcp/shared';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function CheckoutPage() {
  const router = useRouter();
  const { country, currency, customer, cart, showToast } = useStore();

  const [sessionData, setSessionData] = useState<any>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('new');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    postalCode: '',
    countryCode: country,
  });

  useEffect(() => {
    setForm((f) => ({ ...f, countryCode: country }));
  }, [country]);

  useEffect(() => {
    if (!customer) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      apiRequest('/checkout/session', {
        method: 'POST',
        body: JSON.stringify({ countryCode: country, currencyCode: currency }),
      }),
      apiRequest('/me/addresses'),
    ])
      .then(([sess, addrs]) => {
        setSessionData(sess);
        setAddresses(addrs || []);
        if (addrs?.length > 0) {
          const def = addrs.find((a: any) => a.isDefault) || addrs[0];
          setSelectedAddressId(def.id);
        }
        const methods = sess?.eligiblePaymentMethods || [];
        if (methods.length > 0) setPaymentMethod(methods[0].code);
      })
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
  }, [customer, country, currency]);

  if (!customer) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <Lock className="h-10 w-10 text-amber-700 mx-auto" />
        <h1 className="font-editorial text-3xl font-bold">Sign In to Complete Prepaid Checkout</h1>
        <p className="text-sm text-slate-600">
          Your cart items are preserved. Sign in or create a verified customer account to reserve inventory and pay securely.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link href="/login?redirect=/checkout" className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white">
            Sign In
          </Link>
          <Link href="/register?redirect=/checkout" className="rounded-xl border border-stone-300 px-6 py-3 text-sm font-semibold">
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const addr =
        selectedAddressId !== 'new'
          ? addresses.find((a) => a.id === selectedAddressId)
          : form;

      if (!addr || !addr.fullName || !addr.addressLine1 || !addr.postalCode) {
        throw new Error('Please complete your shipping address');
      }
      if (!paymentMethod) {
        throw new Error('Please select a prepaid payment method');
      }

      const idempotencyKey = `idem_${sessionData.checkoutSession}_${Date.now()}`;
      const attemptRes = await apiRequest('/payments/attempt', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey,
          checkoutSession: sessionData.checkoutSession,
          paymentMethod,
          currencyCode: currency,
          shippingAddress: {
            fullName: addr.fullName,
            phone: addr.phone,
            addressLine1: addr.addressLine1,
            addressLine2: addr.addressLine2 || '',
            city: addr.city,
            state: addr.state,
            postalCode: addr.postalCode,
            countryCode: addr.countryCode || country,
          },
        }),
      });

      sessionStorage.setItem('gcp_active_payment', JSON.stringify(attemptRes));
      router.push(`/payment/processing?attemptId=${attemptRes.attempt.id}`);
    } catch (err: any) {
      setError(err.message);
      showToast(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-16 text-center text-slate-600">Reserving stock & loading prepaid methods...</div>;
  }

  const summary = sessionData?.cart || cart;
  const methods: any[] = sessionData?.eligiblePaymentMethods || [];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-slate-900">
            Secure Prepaid Checkout
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inventory reserved for 15 minutes • 100% Prepaid Only (COD strictly disabled)
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
          <ShieldCheck className="h-4 w-4" /> TLS + HMAC Verified Gateway
        </span>
      </div>

      {error && (
        <div className="mb-6 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <form onSubmit={handlePayNow} className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-8">
          {/* Address Section */}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
            <h2 className="font-editorial text-xl font-bold text-slate-900">
              1. Delivery Address
            </h2>

            {addresses.length > 0 && (
              <div className="space-y-2">
                {addresses.map((a) => (
                  <label
                    key={a.id}
                    className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer ${
                      selectedAddressId === a.id
                        ? 'border-slate-900 bg-stone-50'
                        : 'border-stone-200'
                    }`}
                  >
                    <input
                      type="radio"
                      name="addr"
                      checked={selectedAddressId === a.id}
                      onChange={() => setSelectedAddressId(a.id)}
                      className="mt-1"
                    />
                    <div className="text-sm">
                      <p className="font-semibold text-slate-900">
                        {a.fullName} ({a.label})
                      </p>
                      <p className="text-slate-600">
                        {a.addressLine1}, {a.city}, {a.state} {a.postalCode}, {a.countryCode}
                      </p>
                      <p className="text-slate-500 text-xs">{a.phone}</p>
                    </div>
                  </label>
                ))}
                <label className="flex items-center gap-2 text-sm font-medium text-amber-700 cursor-pointer pt-1">
                  <input
                    type="radio"
                    name="addr"
                    checked={selectedAddressId === 'new'}
                    onChange={() => setSelectedAddressId('new')}
                  />
                  <span>Ship to a new international / domestic address</span>
                </label>
              </div>
            )}

            {selectedAddressId === 'new' && (
              <div className="grid sm:grid-cols-2 gap-3 pt-2">
                <input
                  required
                  placeholder="Full Name"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
                />
                <input
                  required
                  placeholder="Phone (with country code)"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
                />
                <input
                  required
                  placeholder="Address Line 1"
                  value={form.addressLine1}
                  onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                  className="sm:col-span-2 rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
                />
                <input
                  required
                  placeholder="City"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
                />
                <input
                  required
                  placeholder="State / Province"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
                />
                <input
                  required
                  placeholder="PIN / Postal Code"
                  value={form.postalCode}
                  onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                  className="rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
                />
                <input
                  required
                  placeholder="Country Code (IN, US, GB...)"
                  value={form.countryCode}
                  onChange={(e) => setForm({ ...form, countryCode: e.target.value.toUpperCase() })}
                  className="rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
                />
              </div>
            )}
          </div>

          {/* Strictly Prepaid Payment Methods */}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-bold text-slate-900">
                2. Select Prepaid Payment Method
              </h2>
              <span className="text-xs font-semibold text-emerald-700">
                Prepaid Only
              </span>
            </div>

            <div className="space-y-3">
              {methods.map((m) => (
                <label
                  key={m.code}
                  className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                    paymentMethod === m.code
                      ? 'border-slate-900 bg-stone-50'
                      : 'border-stone-200 hover:border-stone-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="prepaidMethod"
                    checked={paymentMethod === m.code}
                    onChange={() => setPaymentMethod(m.code)}
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-slate-900">
                        {m.name}
                      </span>
                      <span className="text-[11px] font-mono uppercase bg-stone-200 px-2 py-0.5 rounded text-slate-700">
                        {m.gatewayCode}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{m.description}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Summary & Pay */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4 sticky top-24">
            <h2 className="font-editorial text-xl font-bold text-slate-900">
              Payable Summary
            </h2>
            <div className="divide-y divide-stone-100 max-h-64 overflow-y-auto">
              {(summary?.items || []).map((i: any) => (
                <div key={i.id} className="py-2.5 flex justify-between text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{i.name}</p>
                    <p className="text-xs text-slate-500">Qty: {i.quantity}</p>
                  </div>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(i.lineTotal, summary.currencyCode)}
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-2 border-t border-stone-200 pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="tabular-nums">{formatMoney(summary?.subtotal || 0, currency)}</span>
              </div>
              {summary?.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatMoney(summary.discountAmount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Tax ({summary?.taxRatePct || 18}%)</span>
                <span className="tabular-nums">{formatMoney(summary?.taxAmount || 0, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Shipping</span>
                <span className="tabular-nums">
                  {summary?.shippingAmount === 0 ? 'FREE' : formatMoney(summary?.shippingAmount || 0, currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-3 text-lg font-bold text-slate-900">
                <span>Total Prepaid Amount</span>
                <span className="tabular-nums">{formatMoney(summary?.totalAmount || 0, currency)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !sessionData}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50 transition-colors"
            >
              <CreditCard className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Initiating Gateway...'
                  : `Pay ${formatMoney(summary?.totalAmount || 0, currency)} Now`}
              </span>
            </button>
            <p className="text-[11px] text-center text-slate-500">
              Card numbers and CVV are never stored on our servers. Order confirms only after gateway signature verification.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
