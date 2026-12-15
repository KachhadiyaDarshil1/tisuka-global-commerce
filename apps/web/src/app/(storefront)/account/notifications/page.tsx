'use client';

import React, { useEffect, useState } from 'react';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function NotificationsPage() {
  const { customer } = useStore();
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    if (customer) apiRequest('/me/notifications').then(setItems).catch(() => undefined);
  }, [customer]);

  return (
    <AccountShell title="Notification Centre">
      <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
        {items.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">All caught up — no notifications.</p>
        ) : (
          items.map((n) => (
            <div key={n.id} className="p-5 flex justify-between items-start gap-4">
              <div>
                <p className="font-semibold text-sm text-slate-900">{n.title}</p>
                <p className="text-sm text-slate-600 mt-0.5">{n.message}</p>
                <p className="text-xs text-slate-400 mt-1">{new Date(n.createdAt).toLocaleString()}</p>
              </div>
              {!n.readAt && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/me/notifications/${n.id}/read`, { method: 'POST' });
                    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
                  }}
                  className="text-xs font-semibold text-amber-700 hover:underline"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
