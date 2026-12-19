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
            <div key={r.id} className="py-4 border-b border-stone-100 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-sm text-slate-900">{r.title} ({r.rating} ★)</p>
                {r.product?.slug && (
                  <a href={`/products/${r.product.slug}`} className="text-xs font-medium text-[#9f2089] hover:underline">
                    {r.product.name}
                  </a>
                )}
              </div>
              <p className="text-sm text-slate-600">{r.body}</p>
              {Array.isArray(r.media) && r.media.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {r.media.map((m: any) =>
                    m.type === 'VIDEO' ? (
                      <video
                        key={m.id}
                        src={m.url}
                        controls
                        playsInline
                        preload="metadata"
                        className="h-24 w-36 rounded-lg border border-stone-200 bg-slate-950 object-cover"
                      />
                    ) : (
                      <img
                        key={m.id}
                        src={m.url}
                        alt={r.title}
                        className="h-20 w-20 rounded-lg border border-stone-200 object-cover"
                      />
                    ),
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
