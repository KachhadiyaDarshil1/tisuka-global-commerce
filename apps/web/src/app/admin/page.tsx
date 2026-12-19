'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatMoney } from '@gcp/shared';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiRequest } from '@/lib/api';

export default function AdminDashboardPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    apiRequest(`/admin/dashboard?days=${days}`, { isAdmin: true })
      .then(setData)
      .catch(() => undefined);
  }, [days]);

  const kpis = data?.kpis;

  return (
    <AdminShell
      title="Store Overview"
      subtitle="Live sales, orders, inventory, and quick actions for Tisuka."
    >
      {/* Quick Daily Actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          href="/admin/products"
          className="rounded-xl border border-slate-200 bg-white p-4 hover:border-[#9f2089] transition-colors"
        >
          <p className="text-xs font-bold text-[#9f2089]">+ Add / Manage Products</p>
          <p className="mt-1 text-xs text-slate-500">Upload photos, pricing & stock</p>
        </Link>
        <Link
          href="/admin/orders"
          className="rounded-xl border border-slate-200 bg-white p-4 hover:border-[#9f2089] transition-colors"
        >
          <p className="text-xs font-bold text-slate-900">Manage Prepaid Orders</p>
          <p className="mt-1 text-xs text-slate-500">Verify payments, pack & ship</p>
        </Link>
        <Link
          href="/admin/builder"
          className="rounded-xl border border-slate-200 bg-white p-4 hover:border-[#9f2089] transition-colors"
        >
          <p className="text-xs font-bold text-slate-900">Customize Storefront</p>
          <p className="mt-1 text-xs text-slate-500">Banners, sections, theme & menus</p>
        </Link>
        <Link
          href="/admin/integrations"
          className="rounded-xl border border-slate-200 bg-white p-4 hover:border-[#9f2089] transition-colors"
        >
          <p className="text-xs font-bold text-slate-900">Payments & Shipping</p>
          <p className="mt-1 text-xs text-slate-500">Connect Razorpay, Stripe, couriers</p>
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold border ${
                days === d
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              Last {d} Days
            </button>
          ))}
        </div>
        <div className="flex gap-2 text-xs">
          <Link href="/admin/seo" className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50">
            SEO Centre
          </Link>
          <Link href="/admin/reports" className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50">
            Reports
          </Link>
        </div>
      </div>

      {!kpis ? (
        <div className="p-8 bg-white rounded-2xl border border-slate-200 text-sm text-slate-500">
          Loading live analytics...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {[
              { label: 'Total Revenue', value: formatMoney(kpis.totalRevenue, 'INR') },
              { label: 'Today Sales', value: formatMoney(kpis.todaySales, 'INR') },
              { label: 'Monthly Sales', value: formatMoney(kpis.monthlySales, 'INR') },
              { label: 'Total Orders', value: kpis.totalOrders },
              { label: 'Pending Fulfillment', value: kpis.pendingOrders },
              { label: 'Delivered Orders', value: kpis.deliveredOrders },
              { label: 'Total Customers', value: kpis.totalCustomers },
              { label: 'Active Products', value: kpis.totalProducts },
              { label: 'Low Stock SKUs', value: kpis.lowStockCount },
              { label: 'Out of Stock', value: kpis.outOfStockCount },
              { label: 'Payment Success', value: `${kpis.paymentSuccessRate}%` },
              { label: 'Avg Order Value', value: formatMoney(kpis.averageOrderValue, 'INR') },
            ].map((m) => (
              <div key={m.label} className="min-w-0 rounded-2xl bg-white border border-slate-200 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {m.label}
                </p>
                <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900 tabular-nums break-words">
                  {m.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="min-w-0 rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="font-semibold text-slate-900 text-sm">Best-Selling Products</h2>
              <div className="divide-y divide-slate-100">
                {(data.bestSelling || []).map((p: any) => (
                  <div key={p.id} className="py-2.5 flex flex-wrap justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800">{p.name} ({p.sku})</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{p.salesCount} sold</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="min-w-0 rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="font-semibold text-slate-900 text-sm">Low & Out-of-Stock Alerts</h2>
              {(data.lowStockProducts?.length || 0) + (data.outOfStockProducts?.length || 0) === 0 ? (
                <p className="text-xs text-emerald-700">All SKUs are healthy above reorder threshold.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {[...(data.outOfStockProducts || []), ...(data.lowStockProducts || [])].map((item: any) => (
                    <div key={item.id} className="py-2 flex flex-wrap justify-between gap-2 text-xs">
                      <span>{item.product?.name} ({item.product?.sku})</span>
                      <span className="font-semibold text-rose-600">
                        Avail: {item.onHand - item.reserved}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="min-w-0 rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="font-semibold text-slate-900 text-sm">Recent Admin Audit Trail</h2>
              <div className="divide-y divide-slate-100">
                {(data.recentActivity || []).slice(0, 6).map((a: any) => (
                  <div key={a.id} className="py-2 flex flex-wrap justify-between gap-2 text-xs">
                    <span className="min-w-0 break-words">
                      <strong className="text-slate-900">{a.action}</strong> on {a.resource}
                    </span>
                    <span className="text-slate-400 break-all">{a.actorEmail}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="min-w-0 rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="font-semibold text-slate-900 text-sm">Top Customer Search Queries</h2>
              {(data.topSearchQueries || []).length === 0 ? (
                <p className="text-xs text-slate-500">Search analytics populate as customers search the catalog.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {data.topSearchQueries.map((s: any) => (
                    <span key={s.query} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium">
                      {s.query} ({s.count})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </AdminShell>
  );
}
