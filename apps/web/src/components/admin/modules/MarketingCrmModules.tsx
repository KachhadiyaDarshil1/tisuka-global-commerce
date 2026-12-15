'use client';

import React, { useEffect, useState } from 'react';
import { formatMoney } from '@gcp/shared';
import { apiRequest } from '@/lib/api';

export function CustomersCrmAdminModule({ showCrm = false }: { showCrm?: boolean }) {
  const [data, setData] = useState<any>({ customers: [], segments: [] });
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [noteText, setNoteText] = useState('');
  const [segName, setSegName] = useState('');
  const [segDesc, setSegDesc] = useState('');

  const load = () => {
    apiRequest('/admin/customers', { isAdmin: true }).then(setData).catch(() => undefined);
  };
  useEffect(load, []);

  const openCustomer = async (id: string) => {
    const detail = await apiRequest(`/admin/customers/${id}`, { isAdmin: true });
    setSelectedCustomer(detail);
  };

  return (
    <div className="space-y-6">
      {showCrm && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/admin/crm/segments', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({ name: segName, description: segDesc }),
            });
            setSegName('');
            setSegDesc('');
            load();
          }}
          className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-3 gap-3 text-xs"
        >
          <input required placeholder="New Segment Name (e.g. VIP High LTV)" value={segName} onChange={(e) => setSegName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input placeholder="Description" value={segDesc} onChange={(e) => setSegDesc(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">+ Create Customer Segment</button>
        </form>
      )}

      {data.segments?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {data.segments.map((s: any) => (
            <span key={s.id} className="rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-semibold">
              {s.name} ({s._count?.members || 0})
            </span>
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
            <tr>
              <th className="p-3">Customer</th>
              <th className="p-3">Country / Currency</th>
              <th className="p-3">Orders</th>
              <th className="p-3">Lifetime Value</th>
              <th className="p-3">Loyalty</th>
              <th className="p-3">CRM</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.customers.map((c: any) => (
              <tr key={c.id}>
                <td className="p-3">
                  <p className="font-semibold text-slate-900">{c.profile?.firstName} {c.profile?.lastName}</p>
                  <p className="text-slate-500">{c.email}</p>
                </td>
                <td className="p-3">{c.preferredCountry} / {c.preferredCurrency}</td>
                <td className="p-3 tabular-nums">{c._count?.orders || 0}</td>
                <td className="p-3 font-bold tabular-nums">{formatMoney(c.lifetimeValue || 0, 'INR')}</td>
                <td className="p-3 text-amber-700 font-semibold">{c.loyaltyAccount?.tier || 'SILVER'} ({c.loyaltyAccount?.pointsBalance || 0} pts)</td>
                <td className="p-3">
                  <button type="button" onClick={() => openCustomer(c.id)} className="text-amber-700 font-semibold hover:underline">
                    View & Notes
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedCustomer && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 text-xs">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Customer CRM Profile: {selectedCustomer.email}</h3>
            <button type="button" onClick={() => setSelectedCustomer(null)} className="text-slate-500">Close</button>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest(`/admin/customers/${selectedCustomer.id}/notes`, {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({ note: noteText }),
              });
              setNoteText('');
              openCustomer(selectedCustomer.id);
            }}
            className="flex gap-2"
          >
            <input required placeholder="Add internal CRM note..." value={noteText} onChange={(e) => setNoteText(e.target.value)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2" />
            <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Save Note</button>
          </form>
          <div className="space-y-1.5">
            {(selectedCustomer.customerNotes || []).map((n: any) => (
              <p key={n.id} className="rounded bg-stone-50 p-2">
                <strong>{n.adminUser?.email}:</strong> {n.note}
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function MarketingAdminModule({ section = 'marketing' }: { section?: 'marketing' | 'coupons' | 'promotions' | 'loyalty' }) {
  const [data, setData] = useState<any>({ coupons: [], promotions: [], campaigns: [], giftCards: [], abandonedCarts: [], subscribers: 0 });
  const [loyaltyAccounts, setLoyaltyAccounts] = useState<any[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [discountValue, setDiscountValue] = useState('10');
  const [promoName, setPromoName] = useState('');
  const [promoType, setPromoType] = useState('FLASH_SALE');
  const [promoPct, setPromoPct] = useState('15');
  const [promoStartsAt, setPromoStartsAt] = useState('');
  const [promoEndsAt, setPromoEndsAt] = useState('');
  const [promoMinOrder, setPromoMinOrder] = useState('');
  const [promoEligibility, setPromoEligibility] = useState('ALL');
  const [promoProductSlug, setPromoProductSlug] = useState('');
  const [promoCategorySlug, setPromoCategorySlug] = useState('');
  const [promoCountries, setPromoCountries] = useState('');
  const [promoAutoApply, setPromoAutoApply] = useState(false);
  const [editingPromo, setEditingPromo] = useState<any | null>(null);
  const [campName, setCampName] = useState('');
  const [campChannel, setCampChannel] = useState('EMAIL');
  const [gcBalance, setGcBalance] = useState('2500');
  const [gcEmail, setGcEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const load = () => {
    apiRequest('/admin/marketing', { isAdmin: true }).then(setData).catch(() => undefined);
    apiRequest('/admin/loyalty', { isAdmin: true }).then(setLoyaltyAccounts).catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{errMsg}</div>}

      {(section === 'coupons' || section === 'marketing') && (
        <div className="space-y-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/admin/marketing/coupons', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({ code, name, discountType: 'PERCENTAGE', discountValue: Number(discountValue) }),
              });
              setCode('');
              setName('');
              setMsg('Coupon created');
              load();
            }}
            className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-4 gap-3 text-xs"
          >
            <input required placeholder="Coupon Code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="rounded-lg border border-slate-300 px-3 py-2 uppercase font-mono" />
            <input required placeholder="Offer Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
            <input required type="number" placeholder="Discount %" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
            <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">+ Create Coupon</button>
          </form>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2 text-xs">
            <h2 className="font-bold text-sm">Prepaid Coupons ({data.coupons.length})</h2>
            {data.coupons.map((c: any) => (
              <div key={c.id} className="flex justify-between items-center py-2 border-b border-slate-100">
                <span><strong className="font-mono">{c.code}</strong> — {c.name} ({c.discountValue}{c.discountType === 'PERCENTAGE' ? '%' : ' INR'})</span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/admin/marketing/coupons/${c.id}`, {
                        method: 'PATCH',
                        isAdmin: true,
                        body: JSON.stringify({ isActive: !c.isActive }),
                      });
                      load();
                    }}
                    className={`font-semibold ${c.isActive ? 'text-emerald-700' : 'text-slate-400'}`}
                  >
                    {c.isActive ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/admin/marketing/coupons/${c.id}`, { method: 'DELETE', isAdmin: true });
                      load();
                    }}
                    className="text-rose-600"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(section === 'promotions' || section === 'marketing') && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErrMsg('');
              setMsg('');
              try {
                await apiRequest('/admin/marketing/promotions', {
                  method: 'POST',
                  isAdmin: true,
                  body: JSON.stringify({
                    name: promoName,
                    type: promoType,
                    discountPct: Number(promoPct),
                    startsAt: promoStartsAt ? new Date(promoStartsAt).toISOString() : null,
                    endsAt: promoEndsAt ? new Date(promoEndsAt).toISOString() : null,
                    targetFilter: {
                      minOrderAmount: promoMinOrder ? Number(promoMinOrder) : 0,
                      customerEligibility: promoEligibility,
                      productSlug: promoProductSlug.trim() || undefined,
                      categorySlug: promoCategorySlug.trim() || undefined,
                      countries: promoCountries.trim()
                        ? promoCountries.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean)
                        : undefined,
                      autoApply: promoAutoApply,
                    },
                  }),
                });
                setPromoName('');
                setPromoMinOrder('');
                setPromoProductSlug('');
                setPromoCategorySlug('');
                setPromoCountries('');
                setPromoStartsAt('');
                setPromoEndsAt('');
                setMsg('Promotion created and saved');
                load();
              } catch (err: any) {
                setErrMsg(err?.message || 'Failed to create promotion.');
              }
            }}
            className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 text-xs"
          >
            <h3 className="font-bold text-sm">Create Scheduled Promotion</h3>
            <div className="grid sm:grid-cols-4 gap-3">
              <input required placeholder="Promotion Name" value={promoName} onChange={(e) => setPromoName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
              <select value={promoType} onChange={(e) => setPromoType(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
                {['FLASH_SALE', 'CATEGORY_PROMO', 'PRODUCT_PROMO', 'REPEAT_CUSTOMER', 'FIRST_ORDER', 'BUY_X_GET_Y'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <input required type="number" step="0.01" min={0.01} max={90} placeholder="Discount %" value={promoPct} onChange={(e) => setPromoPct(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
              <select value={promoEligibility} onChange={(e) => setPromoEligibility(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
                <option value="ALL">All Customers</option>
                <option value="FIRST_ORDER">First-Order Only</option>
                <option value="REPEAT_CUSTOMER">Repeat Customers Only</option>
              </select>
              <div>
                <label className="block text-[10px] text-slate-500">Starts At (optional)</label>
                <input type="datetime-local" value={promoStartsAt} onChange={(e) => setPromoStartsAt(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500">Ends At (optional)</label>
                <input type="datetime-local" value={promoEndsAt} onChange={(e) => setPromoEndsAt(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500">Min Order (INR)</label>
                <input type="number" min={0} placeholder="0" value={promoMinOrder} onChange={(e) => setPromoMinOrder(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500">Product / Category Slug</label>
                <div className="flex gap-1">
                  <input placeholder="Product slug" value={promoProductSlug} onChange={(e) => setPromoProductSlug(e.target.value)} className="w-1/3 rounded-lg border border-slate-300 px-2 py-1.5" />
                  <input placeholder="Category slug" value={promoCategorySlug} onChange={(e) => setPromoCategorySlug(e.target.value)} className="w-1/3 rounded-lg border border-slate-300 px-2 py-1.5" />
                  <input placeholder="Countries (US,GB)" value={promoCountries} onChange={(e) => setPromoCountries(e.target.value)} className="w-1/3 rounded-lg border border-slate-300 px-2 py-1.5 uppercase" />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input type="checkbox" checked={promoAutoApply} onChange={(e) => setPromoAutoApply(e.target.checked)} />
                Auto-apply eligible discount in server checkout calculation
              </label>
              <button className="rounded-lg bg-amber-600 font-semibold text-white px-4 py-2">+ Create Promotion</button>
            </div>
          </form>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="font-bold text-sm">Promotions & Eligibility Controls ({(data.promotions || []).length})</h3>
            {(data.promotions || []).map((p: any) =>
              editingPromo?.id === p.id ? (
                <div key={p.id} className="rounded-xl border border-amber-300 bg-amber-50/40 p-3 space-y-2">
                  <div className="grid sm:grid-cols-4 gap-2">
                    <input value={editingPromo.name} onChange={(e) => setEditingPromo({ ...editingPromo, name: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
                    <select value={editingPromo.type} onChange={(e) => setEditingPromo({ ...editingPromo, type: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
                      {['FLASH_SALE', 'CATEGORY_PROMO', 'PRODUCT_PROMO', 'REPEAT_CUSTOMER', 'FIRST_ORDER', 'BUY_X_GET_Y'].map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    <input type="number" step="0.01" min={0.01} max={90} value={editingPromo.discountPct} onChange={(e) => setEditingPromo({ ...editingPromo, discountPct: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
                    <select value={editingPromo.customerEligibility} onChange={(e) => setEditingPromo({ ...editingPromo, customerEligibility: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
                      <option value="ALL">All Customers</option>
                      <option value="FIRST_ORDER">First-Order Only</option>
                      <option value="REPEAT_CUSTOMER">Repeat Customers</option>
                    </select>
                    <input type="datetime-local" value={editingPromo.startsAt} onChange={(e) => setEditingPromo({ ...editingPromo, startsAt: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
                    <input type="datetime-local" value={editingPromo.endsAt} onChange={(e) => setEditingPromo({ ...editingPromo, endsAt: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
                    <input type="number" min={0} placeholder="Min Order INR" value={editingPromo.minOrderAmount} onChange={(e) => setEditingPromo({ ...editingPromo, minOrderAmount: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
                    <input placeholder="Product Slug" value={editingPromo.productSlug} onChange={(e) => setEditingPromo({ ...editingPromo, productSlug: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
                    <input placeholder="Category Slug" value={editingPromo.categorySlug || ''} onChange={(e) => setEditingPromo({ ...editingPromo, categorySlug: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
                    <input placeholder="Countries (CSV)" value={editingPromo.countries || ''} onChange={(e) => setEditingPromo({ ...editingPromo, countries: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 uppercase" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-4">
                      <label className="flex items-center gap-1.5 font-semibold">
                        <input type="checkbox" checked={Boolean(editingPromo.isActive)} onChange={(e) => setEditingPromo({ ...editingPromo, isActive: e.target.checked })} />
                        Active
                      </label>
                      <label className="flex items-center gap-1.5 font-semibold">
                        <input type="checkbox" checked={Boolean(editingPromo.autoApply)} onChange={(e) => setEditingPromo({ ...editingPromo, autoApply: e.target.checked })} />
                        Auto-apply at Checkout
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setErrMsg('');
                          setMsg('');
                          try {
                            await apiRequest(`/admin/marketing/promotions/${p.id}`, {
                              method: 'PATCH',
                              isAdmin: true,
                              body: JSON.stringify({
                                name: editingPromo.name.trim(),
                                type: editingPromo.type,
                                discountPct: Number(editingPromo.discountPct),
                                isActive: Boolean(editingPromo.isActive),
                                startsAt: editingPromo.startsAt ? new Date(editingPromo.startsAt).toISOString() : null,
                                endsAt: editingPromo.endsAt ? new Date(editingPromo.endsAt).toISOString() : null,
                                targetFilter: {
                                  minOrderAmount: Number(editingPromo.minOrderAmount || 0),
                                  customerEligibility: editingPromo.customerEligibility,
                                  productSlug: editingPromo.productSlug.trim() || undefined,
                                  categorySlug: (editingPromo.categorySlug || '').trim() || undefined,
                                  countries: (editingPromo.countries || '').trim()
                                    ? String(editingPromo.countries).split(',').map((c) => c.trim().toUpperCase()).filter(Boolean)
                                    : undefined,
                                  autoApply: Boolean(editingPromo.autoApply),
                                },
                              }),
                            });
                            setEditingPromo(null);
                            setMsg('Promotion updated');
                            load();
                          } catch (err: any) {
                            setErrMsg(err?.message || 'Failed to save promotion.');
                          }
                        }}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
                      >
                        Save
                      </button>
                      <button type="button" onClick={() => setEditingPromo(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold">
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div key={p.id} className="flex flex-wrap justify-between items-center gap-2 py-2 border-b border-slate-100">
                  <div>
                    <span className="font-semibold text-slate-900">{p.name}</span>
                    <span className="ml-2 rounded bg-stone-100 px-2 py-0.5 text-[10px] font-semibold">{p.type} • {p.discountPct}% OFF</span>
                    {p.targetFilter?.autoApply && (
                      <span className="ml-1.5 rounded bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold">AUTO-APPLY</span>
                    )}
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Eligibility: {p.targetFilter?.customerEligibility || 'ALL'}
                      {p.targetFilter?.minOrderAmount ? ` • Min INR ${p.targetFilter.minOrderAmount}` : ''}
                      {p.startsAt ? ` • From ${new Date(p.startsAt).toLocaleDateString()}` : ''}
                      {p.endsAt ? ` to ${new Date(p.endsAt).toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setErrMsg('');
                        await apiRequest(`/admin/marketing/promotions/${p.id}`, {
                          method: 'PATCH',
                          isAdmin: true,
                          body: JSON.stringify({ isActive: !p.isActive }),
                        });
                        setMsg(`Promotion ${!p.isActive ? 'activated' : 'paused'}`);
                        load();
                      }}
                      className={`rounded px-2.5 py-1 font-semibold ${p.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}
                    >
                      {p.isActive ? 'ACTIVE' : 'PAUSED'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPromo({
                          id: p.id,
                          name: p.name,
                          type: p.type,
                          discountPct: String(p.discountPct),
                          isActive: Boolean(p.isActive),
                          startsAt: p.startsAt ? new Date(p.startsAt).toISOString().slice(0, 16) : '',
                          endsAt: p.endsAt ? new Date(p.endsAt).toISOString().slice(0, 16) : '',
                          minOrderAmount: String(p.targetFilter?.minOrderAmount ?? ''),
                          customerEligibility: p.targetFilter?.customerEligibility || 'ALL',
                          productSlug: p.targetFilter?.productSlug || '',
                          categorySlug: p.targetFilter?.categorySlug || '',
                          countries: Array.isArray(p.targetFilter?.countries) ? p.targetFilter.countries.join(',') : '',
                          autoApply: Boolean(p.targetFilter?.autoApply),
                        })
                      }
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ),
            )}

            {(data.promotionHistory || []).length > 0 && (
              <div className="pt-2 space-y-1">
                <p className="text-[11px] font-semibold text-slate-600">Recent Promotion Audit History</p>
                {(data.promotionHistory || []).slice(0, 5).map((h: any) => (
                  <div key={h.id} className="flex justify-between text-[11px] text-slate-500">
                    <span>{h.actorEmail || 'Admin'} • {h.action} ({h.afterData?.name})</span>
                    <span>{new Date(h.createdAt).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm">Abandoned Cart Recovery ({(data.abandonedCarts || []).length})</h3>
              <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${data.messagingStatus?.smtpConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                SMTP: {data.messagingStatus?.smtpConnected ? 'CONNECTED' : data.messagingStatus?.smtpStatus || 'PENDING_CREDENTIALS'}
              </span>
            </div>
            {(data.abandonedCarts || []).length === 0 ? (
              <p className="text-slate-500">No abandoned carts currently awaiting recovery.</p>
            ) : (
              (data.abandonedCarts || []).map((ac: any) => (
                <div key={ac.id} className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {ac.email || `Guest Cart (${ac.cartId.slice(0, 8)})`} • {formatMoney(ac.cartTotal, ac.currencyCode)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Status: <strong>{ac.deliveryStatus || (ac.reminderSent ? 'QUEUED' : 'NOT_SENT')}</strong>
                      {ac.lastReminderAt ? ` • Last attempt: ${new Date(ac.lastReminderAt).toLocaleString()}` : ''}
                      {ac.recoveredAt ? ` • Recovered ${new Date(ac.recoveredAt).toLocaleDateString()}` : ''}
                    </p>
                    {ac.deliveryError && <p className="text-[11px] text-amber-700">{ac.deliveryError}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!ac.recoveredAt && !ac.reminderSent && (
                      <button
                        type="button"
                        onClick={async () => {
                          setErrMsg('');
                          setMsg('');
                          try {
                            const res = await apiRequest(`/admin/marketing/abandoned/${ac.id}/remind`, {
                              method: 'POST',
                              isAdmin: true,
                            });
                            setMsg(
                              res.providerConfigured
                                ? `Reminder queued for ${ac.email}`
                                : `Reminder logged (${res.deliveryStatus}) — configure SMTP credentials in Integrations to deliver emails.`,
                            );
                            load();
                          } catch (err: any) {
                            setErrMsg(err?.message || 'Failed to send abandoned cart reminder.');
                          }
                        }}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
                      >
                        Send Reminder
                      </button>
                    )}
                    {!ac.recoveredAt && ac.reminderSent && ['FAILED', 'PENDING_PROVIDER'].includes(ac.deliveryStatus) && (
                      <button
                        type="button"
                        onClick={async () => {
                          setErrMsg('');
                          setMsg('');
                          try {
                            const res = await apiRequest(`/admin/marketing/abandoned/${ac.id}/remind`, {
                              method: 'POST',
                              isAdmin: true,
                              body: JSON.stringify({ retry: true }),
                            });
                            setMsg(`Retry logged (${res.deliveryStatus}) for ${ac.email}`);
                            load();
                          } catch (err: any) {
                            setErrMsg(err?.message || 'Retry failed.');
                          }
                        }}
                        className="rounded-lg border border-amber-400 bg-amber-50 px-3 py-1.5 font-semibold text-amber-900"
                      >
                        Retry Dispatch
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/admin/marketing/campaigns', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({ name: campName, channel: campChannel, status: 'RUNNING' }),
              });
              setCampName('');
              setMsg('Campaign launched');
              load();
            }}
            className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-3 gap-3 text-xs"
          >
            <input required placeholder="Campaign Name" value={campName} onChange={(e) => setCampName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
            <select value={campChannel} onChange={(e) => setCampChannel(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
              {['EMAIL', 'SMS', 'WHATSAPP', 'PUSH', 'AFFILIATE', 'INFLUENCER'].map((ch) => <option key={ch} value={ch}>{ch}</option>)}
            </select>
            <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">+ Launch Campaign</button>
          </form>

          {(data.campaigns || []).length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 text-xs">
              <h3 className="font-bold text-sm">Omnichannel Campaigns ({data.campaigns.length})</h3>
              {data.campaigns.map((camp: any) => (
                <div key={camp.id} className="flex justify-between py-1.5 border-b border-slate-100">
                  <span><strong>{camp.name}</strong> ({camp.channel})</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/admin/marketing/campaigns/${camp.id}`, {
                        method: 'PATCH',
                        isAdmin: true,
                        body: JSON.stringify({ status: camp.status === 'RUNNING' ? 'PAUSED' : 'RUNNING' }),
                      });
                      load();
                    }}
                    className="font-semibold text-amber-700"
                  >
                    {camp.status}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(section === 'loyalty' || section === 'marketing') && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/admin/marketing/gift-cards', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({ balance: Number(gcBalance), recipientEmail: gcEmail || undefined }),
              });
              setGcEmail('');
              setMsg('Prepaid Gift Card issued');
              load();
            }}
            className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-3 gap-3 text-xs"
          >
            <input required type="number" placeholder="Gift Card Balance (INR)" value={gcBalance} onChange={(e) => setGcBalance(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
            <input type="email" placeholder="Recipient Email (optional)" value={gcEmail} onChange={(e) => setGcEmail(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
            <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">+ Issue Gift Card</button>
          </form>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2">
              <h3 className="font-bold text-sm">Gift Cards ({data.giftCards.length})</h3>
              {data.giftCards.map((gc: any) => (
                <div key={gc.id} className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="font-mono font-bold">{gc.code}</span>
                  <span>{formatMoney(gc.currentBalance, gc.currencyCode)}</span>
                </div>
              ))}
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2">
              <h3 className="font-bold text-sm">Loyalty Accounts ({loyaltyAccounts.length})</h3>
              {loyaltyAccounts.map((la) => (
                <div key={la.id} className="flex justify-between items-center py-1.5 border-b border-slate-100">
                  <span>{la.user?.email} ({la.tier}) — <strong>{la.pointsBalance} pts</strong></span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/admin/loyalty/adjust', {
                        method: 'POST',
                        isAdmin: true,
                        body: JSON.stringify({ loyaltyAccountId: la.id, pointsDelta: 50, reason: 'Admin bonus points' }),
                      });
                      load();
                    }}
                    className="rounded border border-slate-300 px-2 py-0.5 font-semibold"
                  >
                    +50 pts
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SupportAdminModule({ mode = 'support' }: { mode?: 'support' | 'notifications' }) {
  const [data, setData] = useState<any>({ tickets: [], contacts: [] });
  const [notifData, setNotifData] = useState<any>({ templates: [], emailLogs: [], smsLogs: [], whatsappLogs: [], providers: [], supportedVariables: [] });
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [tplForm, setTplForm] = useState({ code: '', channel: 'EMAIL', subject: '', body: '', isActive: true });
  const [testEmail, setTestEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const load = () => {
    apiRequest('/admin/support', { isAdmin: true }).then(setData).catch(() => undefined);
    apiRequest('/admin/notifications/overview', { isAdmin: true }).then(setNotifData).catch(() => undefined);
  };
  useEffect(load, []);

  const renderPreview = (templateText: string) => {
    const sampleVars: Record<string, string> = {
      customerName: 'Aarav Mehta',
      orderNumber: 'AUR-2026-10042',
      totalAmount: '14,900.00',
      currencyCode: 'INR',
      trackingNumber: 'AWB-SHP-88412A',
      supportEmail: 'concierge@aureliaglobal.com',
    };
    return templateText.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, k) => sampleVars[k] || `[${k}]`);
  };

  if (mode === 'notifications') {
    const smtpProvider = (notifData.providers || []).find((p: any) => p.code === 'SMTP');
    const smtpConnected = Boolean(smtpProvider?.isEnabled && smtpProvider?.status === 'CONNECTED');

    return (
      <div className="space-y-6 min-w-0">
        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
        {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{errMsg}</div>}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErrMsg('');
            setMsg('');
            try {
              const saved = await apiRequest('/admin/notifications/templates', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify(tplForm),
              });
              setMsg(`Notification template ${saved.code} saved`);
              setTplForm({ code: '', channel: 'EMAIL', subject: '', body: '', isActive: true });
              load();
            } catch (err: any) {
              setErrMsg(err?.message || 'Failed to save notification template.');
            }
          }}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs"
        >
          <h2 className="font-bold text-sm">Notification Template Editor</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Template Code (e.g. ORDER_CONFIRMED)"
              value={tplForm.code}
              onChange={(e) => setTplForm({ ...tplForm, code: e.target.value.toUpperCase() })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <select
              value={tplForm.channel}
              onChange={(e) => setTplForm({ ...tplForm, channel: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              {['EMAIL', 'SMS', 'WHATSAPP', 'PUSH', 'IN_APP'].map((ch) => <option key={ch} value={ch}>{ch}</option>)}
            </select>
            <input
              placeholder="Subject (for EMAIL / IN_APP)"
              value={tplForm.subject}
              onChange={(e) => setTplForm({ ...tplForm, subject: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500">Insert variable:</span>
            {(notifData.supportedVariables || ['customerName', 'orderNumber', 'totalAmount', 'currencyCode', 'trackingNumber']).map((v: string) => (
              <button
                key={v}
                type="button"
                onClick={() => setTplForm({ ...tplForm, body: `${tplForm.body} {{${v}}}`.trimStart() })}
                className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-[11px] hover:bg-slate-100"
              >
                {`{{${v}}}`}
              </button>
            ))}
          </div>
          <textarea
            required
            rows={3}
            placeholder="Template body with safe {{variable}} placeholders..."
            value={tplForm.body}
            onChange={(e) => setTplForm({ ...tplForm, body: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          {tplForm.body && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
              <p className="font-semibold text-[11px] text-slate-600">Live Sample Preview</p>
              {tplForm.subject && <p className="font-semibold text-slate-900">Subject: {renderPreview(tplForm.subject)}</p>}
              <p className="text-slate-700 whitespace-pre-wrap">{renderPreview(tplForm.body)}</p>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={tplForm.isActive} onChange={(e) => setTplForm({ ...tplForm, isActive: e.target.checked })} />
              Template Active
            </label>
            <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Save Notification Template</button>
          </div>
        </form>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-sm">Saved Notification Templates ({(notifData.templates || []).length})</h2>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
              <input
                type="email"
                placeholder="Test email recipient..."
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                className="min-w-0 w-full sm:w-auto flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px]"
              />
              <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${smtpConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                {smtpConnected ? 'SMTP Connected' : 'Test Send Requires Connected Provider'}
              </span>
            </div>
          </div>
          {(notifData.templates || []).length === 0 ? (
            <p className="text-slate-500">No notification templates created yet.</p>
          ) : (
            (notifData.templates || []).map((tpl: any) => (
              <div key={tpl.id} className="rounded-xl border border-slate-100 p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-slate-900">{tpl.code}</span>
                    <span className="ml-2 rounded bg-stone-100 px-2 py-0.5 text-[10px] font-semibold">{tpl.channel}</span>
                    <span className={`ml-2 rounded px-2 py-0.5 text-[10px] font-bold ${tpl.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                      {tpl.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setTplForm({ code: tpl.code, channel: tpl.channel, subject: tpl.subject || '', body: tpl.body, isActive: Boolean(tpl.isActive) })}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setErrMsg('');
                        await apiRequest(`/admin/notifications/templates/${tpl.id}`, {
                          method: 'PATCH',
                          isAdmin: true,
                          body: JSON.stringify({ isActive: !tpl.isActive }),
                        });
                        load();
                      }}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                    >
                      {tpl.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      disabled={!smtpConnected && tpl.channel === 'EMAIL'}
                      title={smtpConnected ? 'Queue test email' : 'Configure SMTP credentials in Integrations to enable test send'}
                      onClick={async () => {
                        setErrMsg('');
                        setMsg('');
                        try {
                          await apiRequest(`/admin/notifications/templates/${tpl.id}/test-send`, {
                            method: 'POST',
                            isAdmin: true,
                            body: JSON.stringify({ toEmail: testEmail || undefined }),
                          });
                          setMsg(`Test notification queued for ${tpl.code}`);
                          load();
                        } catch (err: any) {
                          setErrMsg(err?.message || 'Test send rejected.');
                        }
                      }}
                      className="rounded bg-amber-600 px-2.5 py-1 font-semibold text-white disabled:opacity-40"
                    >
                      Test Send
                    </button>
                  </div>
                </div>
                {tpl.subject && <p className="text-slate-700 font-semibold">Subject: {tpl.subject}</p>}
                <p className="text-slate-600 whitespace-pre-wrap">{tpl.body}</p>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await apiRequest('/admin/notifications/broadcast', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({ title: broadcastTitle, message: broadcastMsg }),
            });
            setBroadcastTitle('');
            setBroadcastMsg('');
            setMsg(`Broadcast delivered to ${res.notifiedCount} active customer notification centres`);
          }}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs"
        >
          <h2 className="font-bold text-sm">Broadcast In-App Customer Notification</h2>
          <input required placeholder="Notification Title" value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <textarea required rows={2} placeholder="Message" value={broadcastMsg} onChange={(e) => setBroadcastMsg(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Send Broadcast</button>
        </form>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2 text-xs min-w-0">
          <h2 className="font-bold text-sm">Transactional Email Queue Logs ({notifData.emailLogs.length})</h2>
          {notifData.emailLogs.map((l: any) => (
            <div key={l.id} className="flex flex-wrap justify-between gap-2 py-1.5 border-b border-slate-100">
              <span className="min-w-0 break-all">{l.toEmail} — {l.subject}</span>
              <span className="font-semibold text-emerald-700">{l.status}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h2 className="font-bold text-sm text-slate-900">Customer Support Tickets ({data.tickets.length})</h2>
        {data.tickets.map((t: any) => (
          <div key={t.id} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <span className="font-semibold">{t.ticketNumber} — {t.subject} ({t.user?.email})</span>
              <select
                value={t.status}
                onChange={async (e) => {
                  await apiRequest(`/admin/support/${t.id}`, {
                    method: 'PATCH',
                    isAdmin: true,
                    body: JSON.stringify({ status: e.target.value }),
                  });
                  load();
                }}
                className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold"
              >
                {['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'].map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
            {(t.messages || []).map((m: any) => (
              <div key={m.id} className="bg-slate-50 rounded-lg p-2.5 space-y-0.5">
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <strong className="text-slate-700">{m.senderType}{m.isInternal ? ' (INTERNAL)' : ''}</strong>
                  {m.createdAt && <span>{new Date(m.createdAt).toLocaleString()}</span>}
                </div>
                <p>{m.body}</p>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <input
                placeholder="Write reply to customer..."
                value={replyText[t.id] || ''}
                onChange={(e) => setReplyText({ ...replyText, [t.id]: e.target.value })}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!replyText[t.id]?.trim()) return;
                  try {
                    await apiRequest(`/admin/support/${t.id}/reply`, {
                      method: 'POST',
                      isAdmin: true,
                      body: JSON.stringify({ message: replyText[t.id].trim(), status: 'IN_PROGRESS' }),
                    });
                    setReplyText({ ...replyText, [t.id]: '' });
                    setMsg(`Reply sent on ticket ${t.ticketNumber}`);
                    load();
                  } catch (err: any) {
                    setMsg(err?.message || 'Failed to send reply');
                  }
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
              >
                Send Reply
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2 text-xs">
        <h2 className="font-bold text-sm">Contact Us Inquiries ({data.contacts.length})</h2>
        {data.contacts.map((c: any) => (
          <div key={c.id} className="py-2 border-b border-slate-100 flex justify-between items-center gap-3">
            <div>
              <p className="font-semibold">{c.subject} — {c.name} ({c.email})</p>
              <p className="text-slate-600">{c.message}</p>
            </div>
            <select
              value={c.status}
              onChange={async (e) => {
                await apiRequest(`/admin/support/contacts/${c.id}`, {
                  method: 'PATCH',
                  isAdmin: true,
                  body: JSON.stringify({ status: e.target.value }),
                });
                load();
              }}
              className="rounded border border-slate-300 px-2 py-1"
            >
              <option value="NEW">NEW</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="RESOLVED">RESOLVED</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}
