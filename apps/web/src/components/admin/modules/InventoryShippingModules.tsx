'use client';

import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

export function InventoryAdminModule() {
  const [items, setItems] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [adjustId, setAdjustId] = useState('');
  const [delta, setDelta] = useState('10');
  const [reason, setReason] = useState('Cycle count restock');
  const [fromWh, setFromWh] = useState('');
  const [toWh, setToWh] = useState('');
  const [transferProductId, setTransferProductId] = useState('');
  const [transferQty, setTransferQty] = useState('5');
  const [msg, setMsg] = useState('');

  const load = () => {
    Promise.all([
      apiRequest('/admin/inventory', { isAdmin: true }),
      apiRequest('/admin/warehouses', { isAdmin: true }),
      apiRequest('/admin/inventory/movements', { isAdmin: true }),
    ])
      .then(([inv, whs, mov]) => {
        setItems(inv || []);
        setWarehouses(whs || []);
        setMovements(mov || []);
        if (inv?.length > 0 && !adjustId) setAdjustId(inv[0].id);
        if (inv?.length > 0 && !transferProductId) setTransferProductId(inv[0].productId);
        if (whs?.length >= 2 && !fromWh) {
          setFromWh(whs[0].id);
          setToWh(whs[1].id);
        }
      })
      .catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/inventory/adjust', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify({
              inventoryItemId: adjustId,
              quantityDelta: Number(delta),
              reason,
            }),
          });
          setMsg('Stock adjustment logged');
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-4 gap-3 text-xs"
      >
        <select value={adjustId} onChange={(e) => setAdjustId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.product?.sku} — {i.warehouse?.code} (On hand: {i.onHand})
            </option>
          ))}
        </select>
        <input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="Qty Delta (+/-)" className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Adjustment Reason" className="rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">Adjust Stock</button>
      </form>

      {warehouses.length >= 2 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiRequest('/admin/inventory/transfer', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({
                  fromWarehouseId: fromWh,
                  toWarehouseId: toWh,
                  productId: transferProductId,
                  quantity: Number(transferQty),
                  notes: 'Inter-warehouse transfer',
                }),
              });
              setMsg('Inter-warehouse stock transfer completed');
              load();
            } catch (err: any) {
              setMsg(err.message);
            }
          }}
          className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-5 gap-3 text-xs"
        >
          <select value={fromWh} onChange={(e) => setFromWh(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
            {warehouses.map((w) => <option key={w.id} value={w.id}>From: {w.code}</option>)}
          </select>
          <select value={toWh} onChange={(e) => setToWh(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
            {warehouses.map((w) => <option key={w.id} value={w.id}>To: {w.code}</option>)}
          </select>
          <select value={transferProductId} onChange={(e) => setTransferProductId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
            {Array.from(new Map(items.map((i) => [i.productId, i.product])).entries()).map(([pid, p]: any) => (
              <option key={pid} value={pid}>{p?.sku} — {p?.name}</option>
            ))}
          </select>
          <input type="number" min="1" value={transferQty} onChange={(e) => setTransferQty(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-amber-600 font-semibold text-white px-4 py-2">Transfer Stock</button>
        </form>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
            <tr>
              <th className="p-3">Warehouse</th>
              <th className="p-3">SKU / Product</th>
              <th className="p-3">On Hand</th>
              <th className="p-3">Reserved</th>
              <th className="p-3">Available</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((i) => (
              <tr key={i.id}>
                <td className="p-3 font-mono">{i.warehouse?.code}</td>
                <td className="p-3 font-semibold">{i.product?.name}</td>
                <td className="p-3 tabular-nums">{i.onHand}</td>
                <td className="p-3 tabular-nums text-amber-700">{i.reserved}</td>
                <td className="p-3 tabular-nums font-bold text-emerald-700">{i.onHand - i.reserved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
        <h3 className="font-bold text-xs uppercase text-slate-500">Recent Stock Movements</h3>
        {movements.slice(0, 10).map((m) => (
          <div key={m.id} className="text-xs flex justify-between py-1.5 border-b border-slate-100">
            <span><strong>{m.type}</strong> ({m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}) — {m.inventoryItem?.product?.sku} • {m.reason}</span>
            <span className="text-slate-400">{new Date(m.createdAt).toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WarehousesAdminModule() {
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [form, setForm] = useState({ code: '', name: '', countryCode: 'IN', state: '', city: '', address: '', postalCode: '' });

  const load = () => {
    apiRequest('/admin/warehouses', { isAdmin: true }).then(setWarehouses).catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/warehouses', { method: 'POST', isAdmin: true, body: JSON.stringify(form) });
          setForm({ code: '', name: '', countryCode: 'IN', state: '', city: '', address: '', postalCode: '' });
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-4 gap-3 text-xs"
      >
        <input required placeholder="Code (e.g. DEL-01)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Warehouse Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Postal Code" value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">+ Add Warehouse</button>
      </form>
      <div className="grid sm:grid-cols-2 gap-4">
        {warehouses.map((w) => (
          <div key={w.id} className="rounded-2xl bg-white border border-slate-200 p-4 text-xs space-y-1">
            <p className="font-bold text-slate-900">{w.name} ({w.code})</p>
            <p className="text-slate-600">{w.address}, {w.city}, {w.state} {w.postalCode}, {w.countryCode}</p>
            <p className="text-amber-700 font-semibold">{w._count?.inventoryItems || 0} tracked SKUs</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SuppliersAdminModule() {
  const [data, setData] = useState<any>({ suppliers: [], purchaseOrders: [] });
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [supForm, setSupForm] = useState({ name: '', code: '', contactName: '', email: '', leadTimeDays: '7' });
  const [poForm, setPoForm] = useState({ supplierId: '', warehouseId: '', productId: '', quantity: '20', unitCost: '5000' });

  const load = () => {
    Promise.all([
      apiRequest('/admin/suppliers', { isAdmin: true }),
      apiRequest('/admin/warehouses', { isAdmin: true }),
      apiRequest('/admin/products', { isAdmin: true }),
    ])
      .then(([s, w, p]) => {
        setData(s);
        setWarehouses(w || []);
        setProducts(p || []);
        if (s.suppliers?.[0] && w?.[0] && p?.[0] && !poForm.supplierId) {
          setPoForm((prev) => ({
            ...prev,
            supplierId: s.suppliers[0].id,
            warehouseId: w[0].id,
            productId: p[0].id,
          }));
        }
      })
      .catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/suppliers', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify({ ...supForm, leadTimeDays: Number(supForm.leadTimeDays) }),
          });
          setSupForm({ name: '', code: '', contactName: '', email: '', leadTimeDays: '7' });
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-5 gap-2 text-xs"
      >
        <input required placeholder="Supplier Name" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Code (SUP-...)" value={supForm.code} onChange={(e) => setSupForm({ ...supForm, code: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input placeholder="Contact Name" value={supForm.contactName} onChange={(e) => setSupForm({ ...supForm, contactName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input type="email" placeholder="Email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">+ Add Supplier</button>
      </form>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const prod = products.find((p) => p.id === poForm.productId);
          await apiRequest('/admin/purchase-orders', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify({
              ...poForm,
              sku: prod?.sku || 'SKU',
              quantity: Number(poForm.quantity),
              unitCost: Number(poForm.unitCost),
              totalAmount: Number(poForm.quantity) * Number(poForm.unitCost),
            }),
          });
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-5 gap-2 text-xs"
      >
        <select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
          {data.suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={poForm.warehouseId} onChange={(e) => setPoForm({ ...poForm, warehouseId: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
          {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
        </select>
        <select value={poForm.productId} onChange={(e) => setPoForm({ ...poForm, productId: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
          {products.map((p) => <option key={p.id} value={p.id}>{p.sku}</option>)}
        </select>
        <input type="number" min="1" value={poForm.quantity} onChange={(e) => setPoForm({ ...poForm, quantity: e.target.value })} placeholder="Order Qty" className="rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-amber-600 font-semibold text-white px-4 py-2">+ Create PO</button>
      </form>

      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
        <h2 className="font-bold text-sm">Approved Suppliers</h2>
        {data.suppliers.map((s: any) => (
          <div key={s.id} className="py-2 border-b border-slate-100 text-xs flex justify-between">
            <span><strong>{s.name}</strong> ({s.code}) • {s.contactName}</span>
            <span>Lead time: {s.leadTimeDays} days</span>
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
        <h2 className="font-bold text-sm">Purchase Orders & Goods Receipts ({data.purchaseOrders.length})</h2>
        {data.purchaseOrders.length === 0 ? (
          <p className="text-xs text-slate-500">No active purchase orders.</p>
        ) : (
          data.purchaseOrders.map((po: any) => (
            <div key={po.id} className="py-2 border-b border-slate-100 text-xs flex justify-between items-center">
              <span><strong className="font-mono">{po.poNumber}</strong> • {po.supplier?.name} → {po.warehouse?.code} • {po.status}</span>
              {po.status !== 'RECEIVED' && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/admin/purchase-orders/${po.id}/receive`, { method: 'POST', isAdmin: true, body: JSON.stringify({}) });
                    load();
                  }}
                  className="rounded-lg bg-emerald-700 px-3 py-1 text-white font-semibold"
                >
                  Receive Goods (GRN)
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ShippingAdminModule() {
  const [data, setData] = useState<any>({ carriers: [], zones: [], methods: [], shipments: [] });
  const [zoneName, setZoneName] = useState('');
  const [countriesCsv, setCountriesCsv] = useState('AU,CA');
  const [baseRate, setBaseRate] = useState('1650');
  const [trackingForm, setTrackingForm] = useState({ shipmentId: '', status: 'IN_TRANSIT', location: 'Mumbai Air Gateway', description: 'Departed international export hub' });
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [editingMethod, setEditingMethod] = useState<any | null>(null);
  const [editingRate, setEditingRate] = useState<any | null>(null);

  const load = () => {
    apiRequest('/admin/shipping', { isAdmin: true })
      .then((d) => {
        setData(d);
        if (d.shipments?.[0] && !trackingForm.shipmentId) {
          setTrackingForm((prev) => ({ ...prev, shipmentId: d.shipments[0].id }));
        }
      })
      .catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{errMsg}</div>}
      <p className="text-[11px] text-slate-500">
        Shipping edits apply only to future prepaid checkouts. Already-confirmed historical orders retain their captured shipping amounts.
      </p>
      <div className="grid sm:grid-cols-3 gap-4">
        {data.carriers.map((c: any) => (
          <div key={c.id} className="rounded-2xl bg-white border border-slate-200 p-4 text-xs flex justify-between items-center">
            <div>
              <p className="font-bold text-slate-900">{c.name}</p>
              <p className="text-slate-500">{c.isDomestic ? 'Domestic ' : ''}{c.isIntl ? 'International' : ''}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiRequest(`/admin/shipping/carriers/${c.code}`, {
                  method: 'PATCH',
                  isAdmin: true,
                  body: JSON.stringify({ isActive: !c.isActive }),
                });
                load();
              }}
              className={`rounded px-2.5 py-1 font-semibold ${c.isActive ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'}`}
            >
              {c.isActive ? 'ACTIVE' : 'OFF'}
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/shipping/zones', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify({
              name: zoneName,
              countries: countriesCsv.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
              methodId: data.methods?.[0]?.id,
              baseRate: Number(baseRate),
            }),
          });
          setZoneName('');
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-4 gap-3 text-xs"
      >
        <input required placeholder="New Shipping Zone Name" value={zoneName} onChange={(e) => setZoneName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Countries (e.g. AU,CA)" value={countriesCsv} onChange={(e) => setCountriesCsv(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required type="number" placeholder="Base Rate (INR)" value={baseRate} onChange={(e) => setBaseRate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">+ Create Shipping Zone</button>
      </form>

      {data.shipments.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest(`/admin/shipping/shipments/${trackingForm.shipmentId}/events`, {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({
                status: trackingForm.status,
                location: trackingForm.location,
                description: trackingForm.description,
              }),
            });
            load();
          }}
          className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-5 gap-2 text-xs"
        >
          <select value={trackingForm.shipmentId} onChange={(e) => setTrackingForm({ ...trackingForm, shipmentId: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
            {data.shipments.map((sh: any) => <option key={sh.id} value={sh.id}>{sh.trackingNumber}</option>)}
          </select>
          <select value={trackingForm.status} onChange={(e) => setTrackingForm({ ...trackingForm, status: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
            {['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'EXCEPTION'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input required placeholder="Location" value={trackingForm.location} onChange={(e) => setTrackingForm({ ...trackingForm, location: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input required placeholder="Description" value={trackingForm.description} onChange={(e) => setTrackingForm({ ...trackingForm, description: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-amber-600 font-semibold text-white px-4 py-2">Push Tracking Event</button>
        </form>
      )}

      {data.shipments.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-sm">Shipments &amp; Shiprocket Dispatch Console ({data.shipments.length})</h2>
            <span className="text-[11px] text-slate-500">Sync live tracking, schedule Shiprocket pickups, or download PDF labels</span>
          </div>
          <div className="divide-y divide-slate-100">
            {data.shipments.map((sh: any) => (
              <div key={sh.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono font-semibold text-slate-900">
                    {sh.trackingNumber} — Order {sh.order?.orderNumber} ({sh.carrierCode})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Status: <span className="font-semibold text-slate-800">{sh.status}</span>
                    {sh.courierName ? ` • Courier: ${sh.courierName}` : ''}
                    {sh.externalOrderId ? ` • SR Order #${sh.externalOrderId}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sh.labelUrl?.startsWith('http') && (
                    <a
                      href={sh.labelUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800"
                    >
                      PDF Label
                    </a>
                  )}
                  {sh.externalShipmentId && sh.status !== 'CANCELLED' && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          setErrMsg('');
                          try {
                            const updated = await apiRequest(`/admin/shipments/${sh.id}/shiprocket/sync`, {
                              method: 'POST',
                              isAdmin: true,
                            });
                            setMsg(`Synced tracking for ${sh.trackingNumber}: ${updated.status}`);
                            load();
                          } catch (err: any) {
                            setErrMsg(err?.message || 'Tracking sync failed');
                          }
                        }}
                        className="rounded border border-sky-300 bg-sky-50 px-2.5 py-1 font-semibold text-sky-800"
                      >
                        Sync Shiprocket
                      </button>
                      {!sh.pickupScheduledAt && (
                        <button
                          type="button"
                          onClick={async () => {
                            setErrMsg('');
                            try {
                              await apiRequest(`/admin/shipments/${sh.id}/shiprocket/pickup`, {
                                method: 'POST',
                                isAdmin: true,
                              });
                              setMsg(`Pickup scheduled for ${sh.trackingNumber}`);
                              load();
                            } catch (err: any) {
                              setErrMsg(err?.message || 'Pickup scheduling failed');
                            }
                          }}
                          className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white"
                        >
                          Schedule Pickup
                        </button>
                      )}
                      {!sh.labelUrl?.startsWith('http') && (
                        <button
                          type="button"
                          onClick={async () => {
                            setErrMsg('');
                            try {
                              await apiRequest(`/admin/shipments/${sh.id}/shiprocket/label`, {
                                method: 'POST',
                                isAdmin: true,
                              });
                              setMsg(`Generated label for ${sh.trackingNumber}`);
                              load();
                            } catch (err: any) {
                              setErrMsg(err?.message || 'Label generation failed');
                            }
                          }}
                          className="rounded border border-slate-300 px-2.5 py-1 font-semibold text-slate-700"
                        >
                          Generate Label
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          setErrMsg('');
                          try {
                            await apiRequest(`/admin/shipments/${sh.id}/shiprocket/cancel`, {
                              method: 'POST',
                              isAdmin: true,
                            });
                            setMsg(`Cancelled Shiprocket order for ${sh.trackingNumber}`);
                            load();
                          } catch (err: any) {
                            setErrMsg(err?.message || 'Cancellation failed');
                          }
                        }}
                        className="rounded border border-rose-300 px-2.5 py-1 font-semibold text-rose-700"
                      >
                        Cancel SR
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
        <h2 className="font-bold text-sm">Shipping Methods & Delivery SLAs</h2>
        <div className="space-y-2">
          {(data.methods || []).map((m: any) =>
            editingMethod?.id === m.id ? (
              <div key={m.id} className="rounded-xl border border-amber-300 bg-amber-50/40 p-3 grid sm:grid-cols-6 gap-2 items-center">
                <input
                  value={editingMethod.name}
                  onChange={(e) => setEditingMethod({ ...editingMethod, name: e.target.value })}
                  placeholder="Method Name"
                  className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <input
                  type="number"
                  min={0}
                  value={editingMethod.minDays}
                  onChange={(e) => setEditingMethod({ ...editingMethod, minDays: e.target.value })}
                  placeholder="Min Days"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <input
                  type="number"
                  min={0}
                  value={editingMethod.maxDays}
                  onChange={(e) => setEditingMethod({ ...editingMethod, maxDays: e.target.value })}
                  placeholder="Max Days"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <label className="flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(editingMethod.isActive)}
                    onChange={(e) => setEditingMethod({ ...editingMethod, isActive: e.target.checked })}
                  />
                  Active
                </label>
                <div className="flex gap-1.5 justify-end">
                  <button
                    type="button"
                    onClick={async () => {
                      setErrMsg('');
                      setMsg('');
                      const minD = Number(editingMethod.minDays);
                      const maxD = Number(editingMethod.maxDays);
                      if (!editingMethod.name.trim() || minD < 0 || maxD < minD) {
                        setErrMsg('Shipping method requires a name and valid 0 <= Min Days <= Max Days.');
                        return;
                      }
                      try {
                        await apiRequest(`/admin/shipping/methods/${m.id}`, {
                          method: 'PATCH',
                          isAdmin: true,
                          body: JSON.stringify({
                            name: editingMethod.name.trim(),
                            minDays: minD,
                            maxDays: maxD,
                            isActive: Boolean(editingMethod.isActive),
                          }),
                        });
                        setEditingMethod(null);
                        setMsg(`Updated shipping method ${editingMethod.name.trim()}`);
                        load();
                      } catch (err: any) {
                        setErrMsg(err?.message || 'Failed to update shipping method.');
                      }
                    }}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingMethod(null)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-100">
                <div>
                  <span className="font-semibold text-slate-900">{m.name}</span>
                  <span className="ml-2 font-mono text-[11px] text-slate-500">({m.code})</span>
                  <span className="ml-2 text-slate-600">{m.minDays}–{m.maxDays} days</span>
                  {m.carrier && <span className="ml-2 text-slate-500">• {m.carrier.name}</span>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${m.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                    {m.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setErrMsg('');
                      setEditingMethod({
                        id: m.id,
                        name: m.name,
                        minDays: String(m.minDays),
                        maxDays: String(m.maxDays),
                        isActive: Boolean(m.isActive),
                      });
                    }}
                    className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                  >
                    Edit Method
                  </button>
                </div>
              </div>
            ),
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
        <h2 className="font-bold text-sm">Shipping Zones & Weight Rates</h2>
        {data.zones.map((z: any) => (
          <div key={z.id} className="py-2.5 border-b border-slate-100 text-xs space-y-2">
            <p className="font-semibold text-slate-900">{z.name} — Countries: {(z.countries || []).join(', ')}</p>
            {(z.rates || []).map((r: any) =>
              editingRate?.id === r.id ? (
                <div key={r.id} className="rounded-xl border border-amber-300 bg-amber-50/40 p-3 grid sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-500">Zone</label>
                    <select
                      value={editingRate.zoneId}
                      onChange={(e) => setEditingRate({ ...editingRate, zoneId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                    >
                      {(data.zones || []).map((zn: any) => <option key={zn.id} value={zn.id}>{zn.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Method</label>
                    <select
                      value={editingRate.methodId}
                      onChange={(e) => setEditingRate({ ...editingRate, methodId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                    >
                      {(data.methods || []).map((mt: any) => <option key={mt.id} value={mt.id}>{mt.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Base Rate ({editingRate.currencyCode})</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={editingRate.baseRate}
                      onChange={(e) => setEditingRate({ ...editingRate, baseRate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Per Kg Rate</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={editingRate.perKgRate}
                      onChange={(e) => setEditingRate({ ...editingRate, perKgRate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Min Weight (g)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingRate.minWeightGrams}
                      onChange={(e) => setEditingRate({ ...editingRate, minWeightGrams: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Max Weight (g)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingRate.maxWeightGrams}
                      onChange={(e) => setEditingRate({ ...editingRate, maxWeightGrams: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Free Above (optional)</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      placeholder="None"
                      value={editingRate.freeAboveAmount}
                      onChange={(e) => setEditingRate({ ...editingRate, freeAboveAmount: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setErrMsg('');
                        setMsg('');
                        const base = Number(editingRate.baseRate);
                        const perKg = Number(editingRate.perKgRate);
                        const minW = Number(editingRate.minWeightGrams);
                        const maxW = Number(editingRate.maxWeightGrams);
                        const freeVal = editingRate.freeAboveAmount === '' ? null : Number(editingRate.freeAboveAmount);
                        if (base < 0 || perKg < 0 || minW < 0 || maxW < minW || (freeVal !== null && freeVal < 0)) {
                          setErrMsg('Rates and thresholds must be non-negative, and Min Weight <= Max Weight.');
                          return;
                        }
                        try {
                          await apiRequest(`/admin/shipping/rates/${r.id}`, {
                            method: 'PATCH',
                            isAdmin: true,
                            body: JSON.stringify({
                              zoneId: editingRate.zoneId,
                              methodId: editingRate.methodId,
                              baseRate: base,
                              perKgRate: perKg,
                              minWeightGrams: minW,
                              maxWeightGrams: maxW,
                              freeAboveAmount: freeVal,
                            }),
                          });
                          setEditingRate(null);
                          setMsg('Shipping rate updated for future checkouts');
                          load();
                        } catch (err: any) {
                          setErrMsg(err?.message || 'Failed to update shipping rate.');
                        }
                      }}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingRate(null)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 pl-2 text-slate-600">
                  <span>
                    • <strong>{r.method?.name}</strong>: Base {r.currencyCode} {r.baseRate} + {r.perKgRate}/kg ({r.minWeightGrams}g–{r.maxWeightGrams}g)
                    {r.freeAboveAmount ? ` • Free above ${r.currencyCode} ${r.freeAboveAmount}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setErrMsg('');
                      setEditingRate({
                        id: r.id,
                        zoneId: r.zoneId,
                        methodId: r.methodId,
                        currencyCode: r.currencyCode || 'INR',
                        baseRate: String(r.baseRate),
                        perKgRate: String(r.perKgRate),
                        minWeightGrams: String(r.minWeightGrams ?? 0),
                        maxWeightGrams: String(r.maxWeightGrams ?? 50000),
                        freeAboveAmount: r.freeAboveAmount !== null && r.freeAboveAmount !== undefined ? String(r.freeAboveAmount) : '',
                      });
                    }}
                    className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Edit Rate
                  </button>
                </div>
              ),
            )}
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2">
        <h2 className="font-bold text-sm">Shipments & Tracking</h2>
        {data.shipments.map((sh: any) => (
          <div key={sh.id} className="py-2 border-b border-slate-100 text-xs flex justify-between">
            <span><strong>{sh.order?.orderNumber}</strong> • {sh.carrierCode} • AWB: <span className="font-mono">{sh.trackingNumber}</span></span>
            <span className="font-semibold text-amber-700">{sh.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
