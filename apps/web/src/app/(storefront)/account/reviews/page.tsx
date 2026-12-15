'use client';

import React, { useEffect, useState } from 'react';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';

export default function CustomerReviewsPage() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    apiRequest('/me/export').then(setData).catch(() => undefined);
  }, []);

  const reviews = data?.account?.reviews || [];
  return (
    <AccountShell title="My Product Reviews">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
        {reviews.length === 0 ? (
          <p className="text-sm text-slate-500">You have not written any product reviews yet.</p>
        ) : (
          reviews.map((r: any) => (
            <div key={r.id} className="py-3 border-b border-stone-100">
              <p className="font-semibold text-sm">{r.title} ({r.rating} ★)</p>
              <p className="text-sm text-slate-600">{r.body}</p>
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
