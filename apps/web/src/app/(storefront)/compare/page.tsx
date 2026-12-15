'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatMoney } from '@gcp/shared';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function ComparePage() {
  const { compareIds, toggleCompare, country, currency, addToCart } = useStore();
  const [products, setProducts] = useState<any[]>([]);

  useEffect(() => {
    apiRequest(`/products?limit=50&country=${country}&currency=${currency}`)
      .then((res) => {
        const list = (res.items || []).filter((p: any) => compareIds.includes(p.id));
        setProducts(list);
      })
      .catch(() => undefined);
  }, [compareIds, country, currency]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="font-editorial text-3xl font-bold text-slate-900">
        Product Comparison
      </h1>
      {products.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-10 text-center space-y-3">
          <p className="text-slate-600">Select up to 4 products to compare side-by-side.</p>
          <Link href="/products" className="inline-block rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">
            Browse Products
          </Link>
        </div>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200">
              <tr>
                <th className="p-4 font-semibold text-slate-500">Attribute</th>
                {products.map((p) => (
                  <th key={p.id} className="p-4 min-w-[220px]">
                    <img src={p.primaryImage} alt={p.name} className="h-32 w-28 object-cover rounded-lg mb-2" />
                    <Link href={`/products/${p.slug}`} className="font-bold text-slate-900 hover:underline block">
                      {p.name}
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleCompare(p.id)}
                      className="text-xs text-rose-600 mt-1"
                    >
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              <tr>
                <td className="p-4 font-semibold text-slate-500">Price</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4 font-bold tabular-nums">
                    {formatMoney(p.price, p.currencyCode)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-slate-500">Brand</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4">{p.brand?.name || 'Tisuka'}</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-slate-500">Availability</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4">
                    {p.inStock ? 'In Stock' : 'Out of Stock'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-slate-500">Product Type</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4">{p.productType || 'SIMPLE'}</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-slate-500">Structured Attributes</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4 text-xs">
                    {(p.attributes || []).length === 0
                      ? '—'
                      : (p.attributes || []).map((a: any) => `${a.groupName}: ${a.label}`).join(' • ')}
                  </td>
                ))}
              </tr>
              {Array.from(
                new Set(
                  products.flatMap((p) => Object.keys(p.specifications || {})),
                ),
              ).map((specKey) => (
                <tr key={specKey}>
                  <td className="p-4 font-semibold text-slate-500">{specKey}</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-4 text-xs">
                      {p.specifications?.[specKey] !== undefined ? String(p.specifications[specKey]) : '—'}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="p-4 font-semibold text-slate-500">Action</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4">
                    <button
                      type="button"
                      onClick={() => addToCart(p.id, p.variants?.[0]?.id, 1)}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Add to Bag
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
