'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function CustomerQuestionsPage() {
  const { customer } = useStore();
  const [questions, setQuestions] = useState<any[]>([]);

  useEffect(() => {
    if (customer) apiRequest('/me/questions').then(setQuestions).catch(() => undefined);
  }, [customer]);

  return (
    <AccountShell title="My Product Questions">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
        {questions.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-slate-600">You have not asked any product questions yet.</p>
            <Link href="/products" className="inline-block text-sm font-semibold text-amber-700 hover:underline">
              Browse Catalog →
            </Link>
          </div>
        ) : (
          questions.map((q) => (
            <div key={q.id} className="border-b border-stone-100 pb-3 last:border-0 space-y-1">
              <Link href={`/products/${q.product?.slug}`} className="text-xs font-semibold text-amber-700 hover:underline">
                {q.product?.name}
              </Link>
              <p className="font-semibold text-sm text-slate-900">Q: {q.question}</p>
              <p className="text-sm text-slate-600">
                {q.answer ? `A: ${q.answer}` : 'Awaiting product specialist response.'}
              </p>
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
