'use client';

import React, { useEffect, useState } from 'react';
import { formatMoney } from '@gcp/shared';
import { apiRequest } from '@/lib/api';

export function OrdersAdminModule() {
  const [orders, setOrders] = useState<any[]>([]);
  const [returnsData, setReturnsData] = useState<any>({ returns: [], replacements: [], cancellations: [] });
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [returnCarrierMap, setReturnCarrierMap] = useState<Record<string, { carrier: string; awb: string }>>({});
  const [inspectingReturn, setInspectingReturn] = useState<any | null>(null);
  const [inspectOutcome, setInspectOutcome] = useState<'ACCEPTED' | 'PARTIALLY_ACCEPTED' | 'REJECTED' | 'DAMAGED'>('ACCEPTED');
  const [inspectNotes, setInspectNotes] = useState('');
  const [inspectQtys, setInspectQtys] = useState<Record<string, { accepted: number; damaged: number; rejected: number }>>({});
  const [orderTab, setOrderTab] = useState<'ALL' | 'PENDING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED'>('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [pushOrder, setPushOrder] = useState<any | null>(null);
  const [srWeightKg, setSrWeightKg] = useState('0.5');
  const [srLengthCm, setSrLengthCm] = useState('20');
  const [srBreadthCm, setSrBreadthCm] = useState('15');
  const [srHeightCm, setSrHeightCm] = useState('10');
  const [srPickupLoc, setSrPickupLoc] = useState('');
  const [srCourierId, setSrCourierId] = useState<string>('');
  const [srAssignAwb, setSrAssignAwb] = useState(true);
  const [srSchedulePickup, setSrSchedulePickup] = useState(false);
  const [srCouriers, setSrCouriers] = useState<any[]>([]);
  const [srLoadingCouriers, setSrLoadingCouriers] = useState(false);
  const [srBusy, setSrBusy] = useState(false);

  const load = () => {
    apiRequest('/admin/orders', { isAdmin: true }).then(setOrders).catch(() => undefined);
    apiRequest('/admin/returns', { isAdmin: true }).then(setReturnsData).catch(() => undefined);
  };
  useEffect(load, []);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || null;
  const filteredOrders = orders.filter((o) => {
    if (orderTab === 'PENDING' && !['CONFIRMED', 'PROCESSING', 'PACKED'].includes(o.status)) return false;
    if (orderTab === 'SHIPPED' && !['SHIPPED', 'IN_TRANSIT'].includes(o.status)) return false;
    if (orderTab === 'DELIVERED' && o.status !== 'DELIVERED') return false;
    if (orderTab === 'CANCELLED' && o.status !== 'CANCELLED') return false;
    if (orderSearch.trim()) {
      const q = orderSearch.trim().toLowerCase();
      return (
        (o.orderNumber || '').toLowerCase().includes(q) ||
        (o.user?.email || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{errMsg}</div>}

      {/* Meesho Supplier Order Status Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 p-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['ALL', `All (${orders.length})`],
              ['PENDING', `Pending (${orders.filter((o) => ['CONFIRMED', 'PROCESSING', 'PACKED'].includes(o.status)).length})`],
              ['SHIPPED', `Shipped (${orders.filter((o) => ['SHIPPED', 'IN_TRANSIT'].includes(o.status)).length})`],
              ['DELIVERED', `Delivered (${orders.filter((o) => o.status === 'DELIVERED').length})`],
              ['CANCELLED', `Cancelled (${orders.filter((o) => o.status === 'CANCELLED').length})`],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setOrderTab(tabKey)}
              className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                orderTab === tabKey
                  ? 'bg-[#1e1b4b] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={orderSearch}
          onChange={(e) => setOrderSearch(e.target.value)}
          placeholder="Search order # or email..."
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-full sm:w-60 focus:border-[#9f2089] focus:outline-none"
        />
      </div>

      <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
            <tr>
              <th className="p-3">Order #</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Prepaid Method</th>
              <th className="p-3">Total</th>
              <th className="p-3">Status</th>
              <th className="p-3">Fulfillment</th>
              <th className="p-3">Internal Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">
                  No orders in this tab yet.
                </td>
              </tr>
            ) : (
            filteredOrders.map((o) => (
              <tr key={o.id} className={selectedOrderId === o.id ? 'bg-amber-50/40' : ''}>
                <td className="p-3 font-mono font-semibold">{o.orderNumber}</td>
                <td className="p-3">{o.user?.email}</td>
                <td className="p-3"><span className="rounded bg-emerald-50 text-emerald-700 px-2 py-0.5 font-semibold">{o.paymentType} • {o.paymentMethod}</span></td>
                <td className="p-3 font-bold tabular-nums">{formatMoney(o.totalAmount, o.currencyCode)}</td>
                <td className="p-3">
                  <select
                    value={o.status}
                    onChange={async (e) => {
                      await apiRequest(`/admin/orders/${o.id}/status`, {
                        method: 'PATCH',
                        isAdmin: true,
                        body: JSON.stringify({ status: e.target.value }),
                      });
                      setMsg(`Order ${o.orderNumber} updated`);
                      load();
                    }}
                    className="rounded border border-slate-300 px-2 py-1"
                  >
                    {['CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'].map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </td>
                <td className="p-3">
                  {o.shipments?.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      <span className="font-mono font-semibold text-emerald-700">{o.shipments[0].trackingNumber}</span>
                      {o.shipments[0].courierName && (
                        <span className="text-[10px] text-slate-500">
                          {o.shipments[0].courierName} • {o.shipments[0].status}
                        </span>
                      )}
                      {o.shipments[0].externalOrderId && (
                        <span className="text-[10px] font-mono text-sky-700">
                          SR #{o.shipments[0].externalOrderId}
                        </span>
                      )}
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {o.shipments[0].labelUrl?.startsWith('http') ? (
                          <a
                            href={o.shipments[0].labelUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            PDF Label
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              const label = await apiRequest(
                                `/orders/${o.orderNumber}/label/${o.shipments[0].trackingNumber}`,
                                { isAdmin: true },
                              );
                              const blob = new Blob([JSON.stringify(label, null, 2)], { type: 'application/json' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `AWB-${o.shipments[0].trackingNumber}.json`;
                              a.click();
                              setMsg(`Downloaded authorized AWB manifest for ${o.shipments[0].trackingNumber}`);
                            }}
                            className="text-[10px] text-amber-700 hover:underline font-semibold text-left"
                          >
                            AWB Manifest
                          </button>
                        )}
                        {o.shipments[0].externalShipmentId && o.shipments[0].status !== 'CANCELLED' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                setErrMsg('');
                                try {
                                  const res = await apiRequest(`/admin/shipments/${o.shipments[0].id}/shiprocket/sync`, {
                                    method: 'POST',
                                    isAdmin: true,
                                  });
                                  setMsg(`Synced Shiprocket tracking: ${res.status}`);
                                  load();
                                } catch (err: any) {
                                  setErrMsg(err?.message || 'Shiprocket tracking sync failed');
                                }
                              }}
                              className="rounded bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold text-sky-800 hover:bg-sky-100"
                            >
                              Sync
                            </button>
                            {!o.shipments[0].pickupScheduledAt && (
                              <button
                                type="button"
                                onClick={async () => {
                                  setErrMsg('');
                                  try {
                                    await apiRequest(`/admin/shipments/${o.shipments[0].id}/shiprocket/pickup`, {
                                      method: 'POST',
                                      isAdmin: true,
                                    });
                                    setMsg(`Shiprocket pickup scheduled for ${o.shipments[0].trackingNumber}`);
                                    load();
                                  } catch (err: any) {
                                    setErrMsg(err?.message || 'Pickup scheduling failed');
                                  }
                                }}
                                className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                              >
                                Pickup
                              </button>
                            )}
                            {!o.shipments[0].labelUrl?.startsWith('http') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  setErrMsg('');
                                  try {
                                    const res = await apiRequest(`/admin/shipments/${o.shipments[0].id}/shiprocket/label`, {
                                      method: 'POST',
                                      isAdmin: true,
                                    });
                                    setMsg(res.labelUrl ? 'Shiprocket PDF Label generated' : 'Label request sent');
                                    load();
                                  } catch (err: any) {
                                    setErrMsg(err?.message || 'Label generation failed');
                                  }
                                }}
                                className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                              >
                                Gen Label
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {o.countryCode === 'IN' && (
                        <button
                          type="button"
                          onClick={() => {
                            setErrMsg('');
                            setPushOrder(o);
                            setSrCouriers([]);
                            setSrCourierId('');
                            setSrWeightKg('0.5');
                            setSrLengthCm('20');
                            setSrBreadthCm('15');
                            setSrHeightCm('10');
                            setSrPickupLoc('');
                          }}
                          className="rounded-lg bg-[#9f2089] px-2.5 py-1 text-white font-semibold hover:opacity-90"
                        >
                          Push to Shiprocket
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          setErrMsg('');
                          try {
                            const sh = await apiRequest(`/admin/orders/${o.id}/shipment`, {
                              method: 'POST',
                              isAdmin: true,
                              body: JSON.stringify({
                                carrierCode: o.countryCode === 'IN' ? 'SHIPROCKET' : 'DHL_EXPRESS',
                              }),
                            });
                            setMsg(`Shipment created: ${sh.trackingNumber}`);
                            load();
                          } catch (err: any) {
                            setErrMsg(err?.message || 'Failed to generate AWB');
                          }
                        }}
                        className="rounded-lg bg-slate-900 px-2.5 py-1 text-white font-semibold"
                      >
                        {o.countryCode === 'IN' ? 'Quick AWB' : 'DHL AWB'}
                      </button>
                    </div>
                  )}
                </td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => {
                      setErrMsg('');
                      setSelectedOrderId(selectedOrderId === o.id ? null : o.id);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {selectedOrderId === o.id ? 'Hide Notes' : `Notes (${o.notes?.length || 0})`}
                  </button>
                </td>
              </tr>
            ))
            )}
          </tbody>
        </table>
      </div>

      {selectedOrder && (
        <div className="rounded-2xl border border-amber-200 bg-white p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-bold text-sm text-slate-900">
                Internal Notes — Order <span className="font-mono">{selectedOrder.orderNumber}</span>
              </h2>
              <p className="text-[11px] font-semibold text-amber-800 mt-0.5">
                INTERNAL STAFF ONLY — Never shown on customer order pages or sent in customer notifications.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedOrderId(null)}
              className="text-slate-500 hover:text-slate-900 font-semibold"
            >
              Close
            </button>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!noteInput.trim()) return;
              setErrMsg('');
              setSavingNote(true);
              try {
                await apiRequest(`/admin/orders/${selectedOrder.id}/notes`, {
                  method: 'POST',
                  isAdmin: true,
                  body: JSON.stringify({ note: noteInput.trim(), isInternal: true }),
                });
                setNoteInput('');
                setMsg(`Internal note saved on order ${selectedOrder.orderNumber}`);
                load();
              } catch (err: any) {
                setErrMsg(err?.message || 'Failed to save internal order note.');
              } finally {
                setSavingNote(false);
              }
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              required
              placeholder="Add an internal note (e.g. QC verification, fraud check, warehouse handoff)..."
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
            />
            <button
              disabled={savingNote}
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {savingNote ? 'Saving...' : '+ Add Internal Note'}
            </button>
          </form>

          <div className="space-y-2">
            {(selectedOrder.notes || []).length === 0 ? (
              <p className="text-slate-500">No internal notes recorded for this order yet.</p>
            ) : (
              (selectedOrder.notes || []).map((n: any) => (
                <div key={n.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                        {n.isInternal ? 'INTERNAL ONLY' : 'STAFF NOTE'}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {n.adminUser?.fullName || n.adminUser?.email || 'Admin Staff'}
                      </span>
                      {n.adminUser?.email && (
                        <span className="text-slate-500">({n.adminUser.email})</span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-slate-800 whitespace-pre-wrap">{n.note}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {pushOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSrBusy(true);
              setErrMsg('');
              try {
                const sh = await apiRequest(`/admin/orders/${pushOrder.id}/shiprocket/push`, {
                  method: 'POST',
                  isAdmin: true,
                  body: JSON.stringify({
                    weightKg: Number(srWeightKg) || 0.5,
                    lengthCm: Number(srLengthCm) || 20,
                    breadthCm: Number(srBreadthCm) || 15,
                    heightCm: Number(srHeightCm) || 10,
                    pickupLocation: srPickupLoc.trim() || undefined,
                    courierId: srCourierId ? Number(srCourierId) : undefined,
                    assignAwb: srAssignAwb,
                    generateLabel: srAssignAwb,
                    schedulePickup: srAssignAwb && srSchedulePickup,
                  }),
                });
                setMsg(
                  `Pushed Order ${pushOrder.orderNumber} to Shiprocket (#${sh.externalOrderId || sh.trackingNumber})`,
                );
                setPushOrder(null);
                load();
              } catch (err: any) {
                setErrMsg(err?.message || 'Push to Shiprocket failed');
              } finally {
                setSrBusy(false);
              }
            }}
            className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Push Order {pushOrder.orderNumber} to Shiprocket
                </h3>
                <p className="text-[11px] text-slate-500">
                  100% Prepaid Adhoc Order &rarr; Courier AWB &rarr; PDF Label &amp; Pickup
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPushOrder(null)}
                className="text-slate-500 hover:text-slate-900 font-semibold"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="space-y-1">
                <span className="font-semibold text-slate-600">Weight (kg)</span>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  required
                  value={srWeightKg}
                  onChange={(e) => setSrWeightKg(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-600">Length (cm)</span>
                <input
                  type="number"
                  min="1"
                  required
                  value={srLengthCm}
                  onChange={(e) => setSrLengthCm(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-600">Breadth (cm)</span>
                <input
                  type="number"
                  min="1"
                  required
                  value={srBreadthCm}
                  onChange={(e) => setSrBreadthCm(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-600">Height (cm)</span>
                <input
                  type="number"
                  min="1"
                  required
                  value={srHeightCm}
                  onChange={(e) => setSrHeightCm(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
            </div>

            <div className="space-y-2">
              <input
                placeholder="Pickup Location Nickname (optional, uses default configured in Shiprocket)"
                value={srPickupLoc}
                onChange={(e) => setSrPickupLoc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={srLoadingCouriers}
                  onClick={async () => {
                    setSrLoadingCouriers(true);
                    setErrMsg('');
                    try {
                      const res = await apiRequest(
                        `/admin/orders/${pushOrder.id}/shiprocket/couriers?weightKg=${encodeURIComponent(srWeightKg)}`,
                        { isAdmin: true },
                      );
                      setSrCouriers(res.couriers || []);
                      if (res.pickupLocation && !srPickupLoc) {
                        setSrPickupLoc(res.pickupLocation);
                      }
                      if (res.couriers?.[0]) {
                        setSrCourierId(String(res.couriers[0].courierCompanyId));
                      }
                    } catch (err: any) {
                      setErrMsg(err?.message || 'Unable to fetch Shiprocket couriers');
                    } finally {
                      setSrLoadingCouriers(false);
                    }
                  }}
                  className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
                >
                  {srLoadingCouriers ? 'Checking Live Rates...' : 'Fetch Live Shiprocket Couriers & Rates'}
                </button>
              </div>
              {srCouriers.length > 0 && (
                <select
                  value={srCourierId}
                  onChange={(e) => setSrCourierId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="">Auto-Select Recommended Shiprocket Courier</option>
                  {srCouriers.map((c: any) => (
                    <option key={c.courierCompanyId} value={c.courierCompanyId}>
                      {c.courierName} — INR {c.rate} (ETD: {c.estimatedDeliveryDays || c.etd || 'Standard'})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={srAssignAwb}
                  onChange={(e) => setSrAssignAwb(e.target.checked)}
                />
                <span>Auto-assign Courier AWB &amp; generate PDF shipping label immediately</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!srAssignAwb}
                  checked={srSchedulePickup}
                  onChange={(e) => setSrSchedulePickup(e.target.checked)}
                />
                <span>Schedule Shiprocket courier pickup immediately after AWB assignment</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPushOrder(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                disabled={srBusy}
                className="rounded-lg bg-[#9f2089] px-4 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {srBusy ? 'Pushing to Shiprocket...' : 'Confirm & Push to Shiprocket'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cancellation Requests Approval Workflow */}
      {(returnsData.cancellations || []).length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
          <h2 className="font-bold text-sm">Order Cancellation Requests ({(returnsData.cancellations || []).length})</h2>
          {(returnsData.cancellations || []).map((c: any) => (
            <div key={c.id} className="py-2.5 border-b border-slate-100 flex flex-wrap justify-between items-center gap-2">
              <div>
                <p className="font-semibold text-slate-900">
                  <span className="font-mono">{c.order?.orderNumber}</span> • Cancelled by {c.cancelledBy} •{' '}
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${c.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : c.status === 'REJECTED' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'}`}>
                    {c.status}
                  </span>
                </p>
                <p className="text-[11px] text-slate-500">Reason: {c.reason}{c.reviewNote ? ` • Note: ${c.reviewNote}` : ''}</p>
              </div>
              {c.status === 'REQUESTED' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      setErrMsg('');
                      try {
                        await apiRequest(`/admin/cancellations/${c.id}/review`, {
                          method: 'POST',
                          isAdmin: true,
                          body: JSON.stringify({ decision: 'APPROVED', note: 'Approved before dispatch' }),
                        });
                        setMsg(`Cancellation approved for ${c.order?.orderNumber}; restock & refund initiated`);
                        load();
                      } catch (err: any) {
                        setErrMsg(err?.message || 'Failed to approve cancellation.');
                      }
                    }}
                    className="rounded bg-emerald-700 px-3 py-1 font-semibold text-white"
                  >
                    Approve Cancel & Refund
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setErrMsg('');
                      try {
                        await apiRequest(`/admin/cancellations/${c.id}/review`, {
                          method: 'POST',
                          isAdmin: true,
                          body: JSON.stringify({ decision: 'REJECTED', note: 'Committed to dispatch' }),
                        });
                        setMsg(`Cancellation rejected for ${c.order?.orderNumber}`);
                        load();
                      } catch (err: any) {
                        setErrMsg(err?.message || 'Failed to reject cancellation.');
                      }
                    }}
                    className="rounded border border-rose-300 px-3 py-1 font-semibold text-rose-700"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Return & Replacement Requests Management */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
          <h2 className="font-bold text-sm">Return Requests & Warehouse Inspection ({returnsData.returns?.length || 0})</h2>
          {(returnsData.returns || []).map((r: any) => {
            const trk = returnCarrierMap[r.id] || {
              carrier: r.returnCarrier || 'SHIPROCKET_REVERSE',
              awb: r.returnTrackingNumber || '',
            };
            return (
              <div key={r.id} className="py-3 border-b border-slate-100 space-y-2">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <span>
                    <strong>{r.order?.orderNumber}</strong> • {r.reasonCode} ({r.user?.email})
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={r.status}
                      disabled={Boolean(r.inspectedAt)}
                      onChange={async (e) => {
                        setErrMsg('');
                        try {
                          await apiRequest(`/admin/returns/${r.id}`, {
                            method: 'PATCH',
                            isAdmin: true,
                            body: JSON.stringify({ status: e.target.value }),
                          });
                          load();
                        } catch (err: any) {
                          setErrMsg(err?.message || 'Status update rejected');
                        }
                      }}
                      className="rounded border border-slate-300 px-2 py-1"
                    >
                      {['REQUESTED', 'APPROVED', 'PICKUP_SCHEDULED', 'IN_TRANSIT', 'RECEIVED', 'COMPLETED', 'REJECTED'].map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    {!r.inspectedAt && (
                      <button
                        type="button"
                        onClick={() => {
                          setInspectingReturn(r);
                          setInspectOutcome('ACCEPTED');
                          setInspectNotes('');
                          const initMap: Record<string, { accepted: number; damaged: number; rejected: number }> = {};
                          for (const it of r.items || []) {
                            initMap[it.id] = { accepted: it.quantity, damaged: 0, rejected: 0 };
                          }
                          setInspectQtys(initMap);
                        }}
                        className="rounded bg-amber-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Inspect
                      </button>
                    )}
                  </div>
                </div>

                {!r.inspectedAt && (
                  <div className="flex flex-wrap gap-1.5">
                    <input
                      placeholder="Return Carrier"
                      value={trk.carrier}
                      onChange={(e) => setReturnCarrierMap({ ...returnCarrierMap, [r.id]: { ...trk, carrier: e.target.value } })}
                      className="rounded border border-slate-300 px-2 py-1 w-36"
                    />
                    <input
                      placeholder="Reverse AWB Tracking #"
                      value={trk.awb}
                      onChange={(e) => setReturnCarrierMap({ ...returnCarrierMap, [r.id]: { ...trk, awb: e.target.value } })}
                      className="rounded border border-slate-300 px-2 py-1 flex-1 font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/admin/returns/${r.id}`, {
                          method: 'PATCH',
                          isAdmin: true,
                          body: JSON.stringify({
                            status: r.status === 'REQUESTED' ? 'PICKUP_SCHEDULED' : r.status,
                            returnCarrier: trk.carrier,
                            returnTrackingNumber: trk.awb,
                          }),
                        });
                        setMsg(`Saved return tracking for ${r.order?.orderNumber}`);
                        load();
                      }}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                    >
                      Save Tracking
                    </button>
                  </div>
                )}

                {r.inspectionOutcome && (
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    Inspection: {r.inspectionOutcome} by {r.inspectedBy}
                    {r.restockedAt ? ' • Restocked' : ' • Not restocked'}
                    {r.refundAmount ? ` • Refund: ${r.order?.currencyCode || 'INR'} ${r.refundAmount}` : ''}
                  </p>
                )}
              </div>
            );
          })}

          {inspectingReturn && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/50 p-4 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-slate-900">Warehouse Return Inspection — {inspectingReturn.order?.orderNumber}</h3>
                <button type="button" onClick={() => setInspectingReturn(null)} className="text-slate-500">Close</button>
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                <select
                  value={inspectOutcome}
                  onChange={(e) => setInspectOutcome(e.target.value as any)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                >
                  <option value="ACCEPTED">ACCEPTED (Restock accepted units & Refund)</option>
                  <option value="PARTIALLY_ACCEPTED">PARTIALLY_ACCEPTED (Partial restock & Refund)</option>
                  <option value="DAMAGED">DAMAGED (Do NOT restock to sellable inventory)</option>
                  <option value="REJECTED">REJECTED (No restock, no refund)</option>
                </select>
                <input
                  placeholder="Inspection notes..."
                  value={inspectNotes}
                  onChange={(e) => setInspectNotes(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
              {(inspectingReturn.items || []).map((ri: any) => {
                const q = inspectQtys[ri.id] || { accepted: ri.quantity, damaged: 0, rejected: 0 };
                return (
                  <div key={ri.id} className="rounded bg-white border border-slate-200 p-2 grid grid-cols-4 gap-2 items-center">
                    <span className="font-mono text-[11px]">{ri.orderItem?.sku || 'Item'} (Req {ri.quantity})</span>
                    <input type="number" min={0} max={ri.quantity} placeholder="Accept" value={q.accepted} onChange={(e) => setInspectQtys({ ...inspectQtys, [ri.id]: { ...q, accepted: Number(e.target.value) } })} className="rounded border px-2 py-1" />
                    <input type="number" min={0} max={ri.quantity} placeholder="Damage" value={q.damaged} onChange={(e) => setInspectQtys({ ...inspectQtys, [ri.id]: { ...q, damaged: Number(e.target.value) } })} className="rounded border px-2 py-1" />
                    <input type="number" min={0} max={ri.quantity} placeholder="Reject" value={q.rejected} onChange={(e) => setInspectQtys({ ...inspectQtys, [ri.id]: { ...q, rejected: Number(e.target.value) } })} className="rounded border px-2 py-1" />
                  </div>
                );
              })}
              <button
                type="button"
                onClick={async () => {
                  setErrMsg('');
                  try {
                    await apiRequest(`/admin/returns/${inspectingReturn.id}/inspect`, {
                      method: 'POST',
                      isAdmin: true,
                      body: JSON.stringify({
                        outcome: inspectOutcome,
                        notes: inspectNotes,
                        items: (inspectingReturn.items || []).map((ri: any) => {
                          const q = inspectQtys[ri.id] || { accepted: 0, damaged: 0, rejected: ri.quantity };
                          return {
                            returnItemId: ri.id,
                            acceptedQty: q.accepted,
                            damagedQty: q.damaged,
                            rejectedQty: q.rejected,
                          };
                        }),
                        initiateRefund: true,
                      }),
                    });
                    setInspectingReturn(null);
                    setMsg('Warehouse inspection finalized');
                    load();
                  } catch (err: any) {
                    setErrMsg(err?.message || 'Inspection failed');
                  }
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
              >
                Finalize Inspection & Process Eligible Restock/Refund
              </button>
            </div>
          )}
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
          <h2 className="font-bold text-sm">Replacement Requests ({returnsData.replacements?.length || 0})</h2>
          {(returnsData.replacements || []).map((r: any) => (
            <div key={r.id} className="py-2 border-b border-slate-100 flex justify-between items-center">
              <span><strong>{r.order?.orderNumber}</strong> • {r.reason}</span>
              <select
                value={r.status}
                onChange={async (e) => {
                  await apiRequest(`/admin/replacements/${r.id}`, {
                    method: 'PATCH',
                    isAdmin: true,
                    body: JSON.stringify({ status: e.target.value }),
                  });
                  load();
                }}
                className="rounded border border-slate-300 px-2 py-1"
              >
                {['REQUESTED', 'APPROVED', 'SHIPPED', 'COMPLETED', 'REJECTED'].map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PaymentsAdminModule({ showFinance = false }: { showFinance?: boolean }) {
  const [data, setData] = useState<any>({ transactions: [], attempts: [], settlements: [], disputes: [] });
  const [payConfig, setPayConfig] = useState<any>({ gateways: [], methods: [] });
  const [settlementForm, setSettlementForm] = useState({ gatewayCode: 'RAZORPAY', settlementRef: '', grossAmount: '', feeAmount: '0' });
  const [disputeForm, setDisputeForm] = useState({ paymentTransactionId: '', disputeRef: '', reason: '', amount: '' });
  const [payMsg, setPayMsg] = useState('');
  const [payErr, setPayErr] = useState('');

  const load = () => {
    apiRequest('/admin/payments', { isAdmin: true }).then((res) => {
      setData(res);
      if (res?.transactions?.[0] && !disputeForm.paymentTransactionId) {
        setDisputeForm((prev) => ({
          ...prev,
          paymentTransactionId: res.transactions[0].id,
          amount: String(res.transactions[0].amount || ''),
        }));
      }
    }).catch(() => undefined);
    apiRequest('/admin/payments/config', { isAdmin: true }).then(setPayConfig).catch(() => undefined);
  };
  useEffect(load, []);

  const totalCaptured = data.transactions.reduce((s: number, t: any) => s + Number(t.amount), 0);

  return (
    <div className="space-y-6">
      {payMsg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{payMsg}</div>}
      {payErr && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{payErr}</div>}
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 font-semibold flex justify-between">
        <span>Prepaid-Only Gateway Ledger: Only verified prepaid transactions are permitted. COD is locked disabled system-wide.</span>
        <span className="tabular-nums">Captured Volume: {formatMoney(totalCaptured, 'INR')}</span>
      </div>

      {/* Prepaid Payment Gateways & Methods Control */}
      <div className="grid md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
          <h3 className="font-bold text-sm">Prepaid Payment Gateways</h3>
          {(payConfig.gateways || []).map((gw: any) => (
            <div key={gw.code} className="flex justify-between items-center py-1.5 border-b border-slate-100">
              <span><strong>{gw.name}</strong> ({(gw.supportedCurrencies || []).join(', ')})</span>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/admin/payments/gateways/${gw.code}`, {
                    method: 'PATCH',
                    isAdmin: true,
                    body: JSON.stringify({ isActive: !gw.isActive }),
                  });
                  load();
                }}
                className={`rounded px-2.5 py-1 font-semibold ${gw.isActive ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'}`}
              >
                {gw.isActive ? 'ACTIVE' : 'DISABLED'}
              </button>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
          <h3 className="font-bold text-sm">Country & Currency Eligible Prepaid Methods</h3>
          {(payConfig.methods || []).map((m: any) => (
            <div key={m.code} className="flex justify-between items-center py-1.5 border-b border-slate-100">
              <span><strong>{m.code}</strong> ({(m.supportedCountries || []).join(', ')})</span>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/admin/payments/methods/${m.code}`, {
                    method: 'PATCH',
                    isAdmin: true,
                    body: JSON.stringify({ isActive: !m.isActive }),
                  });
                  load();
                }}
                className={`rounded px-2.5 py-1 font-semibold ${m.isActive ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'}`}
              >
                {m.isActive ? 'ENABLED' : 'PAUSED'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {showFinance && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/admin/payments/settlements', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({
                ...settlementForm,
                grossAmount: Number(settlementForm.grossAmount),
                feeAmount: Number(settlementForm.feeAmount),
              }),
            });
            setSettlementForm({ gatewayCode: 'RAZORPAY', settlementRef: '', grossAmount: '', feeAmount: '0' });
            load();
          }}
          className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-5 gap-2 text-xs"
        >
          <select value={settlementForm.gatewayCode} onChange={(e) => setSettlementForm({ ...settlementForm, gatewayCode: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
            {['RAZORPAY', 'CASHFREE', 'STRIPE', 'PAYPAL'].map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <input required placeholder="Settlement Ref (UTR)" value={settlementForm.settlementRef} onChange={(e) => setSettlementForm({ ...settlementForm, settlementRef: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input required type="number" placeholder="Gross Amount" value={settlementForm.grossAmount} onChange={(e) => setSettlementForm({ ...settlementForm, grossAmount: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input required type="number" placeholder="Gateway Fee" value={settlementForm.feeAmount} onChange={(e) => setSettlementForm({ ...settlementForm, feeAmount: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">+ Record Settlement</button>
        </form>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
            <tr>
              <th className="p-3">Order</th>
              <th className="p-3">Gateway</th>
              <th className="p-3">Method</th>
              <th className="p-3">Gateway Ref</th>
              <th className="p-3">Amount</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.transactions.map((t: any) => (
              <tr key={t.id}>
                <td className="p-3 font-mono font-semibold">{t.order?.orderNumber}</td>
                <td className="p-3">{t.gatewayCode}</td>
                <td className="p-3">{t.paymentMethod}</td>
                <td className="p-3 font-mono">{t.gatewayReference}</td>
                <td className="p-3 font-bold tabular-nums">{formatMoney(t.amount, t.currencyCode)}</td>
                <td className="p-3 font-semibold text-emerald-700">{t.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.settlements.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2 text-xs">
          <h3 className="font-bold text-sm">Recorded Settlements</h3>
          {data.settlements.map((s: any) => (
            <div key={s.id} className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="font-mono">{s.gatewayCode} • {s.settlementRef}</span>
              <span className="font-bold tabular-nums">Net {formatMoney(s.netAmount, s.currencyCode)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Chargeback & Payment Disputes Management */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 text-xs">
        <div>
          <h3 className="font-bold text-sm">Chargebacks & Payment Disputes ({(data.disputes || []).length})</h3>
          <p className="text-[11px] text-slate-500">
            Recording a dispute tracks provider chargebacks without altering original captured transaction amounts or creating automatic refunds.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPayErr('');
            setPayMsg('');
            try {
              const selectedTx = data.transactions.find((t: any) => t.id === disputeForm.paymentTransactionId);
              await apiRequest('/admin/payments/disputes', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({
                  paymentTransactionId: disputeForm.paymentTransactionId,
                  disputeRef: disputeForm.disputeRef.trim(),
                  reason: disputeForm.reason.trim(),
                  amount: Number(disputeForm.amount),
                  currencyCode: selectedTx?.currencyCode || 'INR',
                }),
              });
              setDisputeForm((prev) => ({ ...prev, disputeRef: '', reason: '' }));
              setPayMsg('Payment dispute recorded and audit logged');
              load();
            } catch (err: any) {
              setPayErr(err?.message || 'Failed to record payment dispute.');
            }
          }}
          className="grid sm:grid-cols-5 gap-2"
        >
          <select
            required
            value={disputeForm.paymentTransactionId}
            onChange={(e) => {
              const tx = data.transactions.find((t: any) => t.id === e.target.value);
              setDisputeForm({
                ...disputeForm,
                paymentTransactionId: e.target.value,
                amount: tx ? String(tx.amount) : disputeForm.amount,
              });
            }}
            className="rounded-lg border border-slate-300 px-3 py-2"
          >
            <option value="">Select Prepaid Transaction</option>
            {(data.transactions || []).map((t: any) => (
              <option key={t.id} value={t.id}>
                {t.order?.orderNumber || 'Order'} • {t.gatewayCode} • {t.currencyCode} {t.amount}
              </option>
            ))}
          </select>
          <input
            required
            placeholder="Provider Dispute Ref"
            value={disputeForm.disputeRef}
            onChange={(e) => setDisputeForm({ ...disputeForm, disputeRef: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
          />
          <input
            required
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Dispute Amount"
            value={disputeForm.amount}
            onChange={(e) => setDisputeForm({ ...disputeForm, amount: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            required
            placeholder="Dispute Reason (e.g. Unrecognized charge)"
            value={disputeForm.reason}
            onChange={(e) => setDisputeForm({ ...disputeForm, reason: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <button
            disabled={!(data.transactions || []).length}
            className="rounded-lg bg-rose-700 font-semibold text-white px-4 py-2 disabled:opacity-40"
          >
            + Record Dispute
          </button>
        </form>

        {(data.disputes || []).length === 0 ? (
          <p className="text-slate-500">No chargebacks or payment disputes recorded.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {(data.disputes || []).map((d: any) => (
              <div key={d.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    <span className="font-mono">{d.disputeRef}</span> • {d.transaction?.order?.orderNumber || 'Tx'} ({d.transaction?.gatewayCode || 'GATEWAY'}) —{' '}
                    <span className="tabular-nums">{formatMoney(d.amount, d.currencyCode)}</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Reason: {d.reason} • Opened {new Date(d.createdAt).toLocaleString()}
                    {d.evidenceSubmittedAt ? ` • Evidence updated ${new Date(d.evidenceSubmittedAt).toLocaleString()}` : ''}
                  </p>
                </div>
                <select
                  value={d.status}
                  onChange={async (e) => {
                    setPayErr('');
                    await apiRequest(`/admin/payments/disputes/${d.id}`, {
                      method: 'PATCH',
                      isAdmin: true,
                      body: JSON.stringify({ status: e.target.value }),
                    });
                    setPayMsg(`Dispute ${d.disputeRef} updated to ${e.target.value}`);
                    load();
                  }}
                  className="rounded border border-slate-300 px-2.5 py-1 font-semibold"
                >
                  {['OPEN', 'UNDER_REVIEW', 'WON', 'LOST'].map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function RefundsAdminModule() {
  const [refunds, setRefunds] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [orderId, setOrderId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('Customer approved prepaid refund');
  const [reconcileRefs, setReconcileRefs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const load = () => {
    Promise.all([
      apiRequest('/admin/refunds', { isAdmin: true }),
      apiRequest('/admin/orders', { isAdmin: true }),
    ])
      .then(([r, o]) => {
        setRefunds(r || []);
        setOrders(o || []);
      })
      .catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{errMsg}</div>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setErrMsg('');
          setMsg('');
          try {
            const ref = await apiRequest('/admin/refunds', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({ orderId, amount: Number(amount), reason }),
            });
            setMsg(`Refund ${ref.refundNumber} submitted (${ref.status}); awaiting gateway confirmation.`);
            load();
          } catch (err: any) {
            setErrMsg(err?.message || 'Failed to initiate refund.');
          }
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-4 gap-3 text-xs"
      >
        <select required value={orderId} onChange={(e) => setOrderId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
          <option value="">Select Paid Order</option>
          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.orderNumber} ({o.currencyCode} {o.totalAmount})
            </option>
          ))}
        </select>
        <input required type="number" step="0.01" placeholder="Refund Amount" value={amount} onChange={(e) => setAmount(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">Initiate Prepaid Refund</button>
      </form>

      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        {refunds.map((r) => (
          <div key={r.id} className="p-4 flex flex-wrap justify-between items-center gap-3 text-xs">
            <div>
              <p className="font-mono font-semibold">{r.refundNumber} — Order {r.order?.orderNumber}</p>
              <p className="text-slate-500">
                {r.reason} • Ref: {r.gatewayRef || 'Awaiting gateway ref'} • Attempts: {r.attemptCount || 1}
              </p>
              {r.failureReason && <p className="text-rose-600">{r.failureReason}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {r.status === 'FAILED' && (
                <button
                  type="button"
                  onClick={async () => {
                    setErrMsg('');
                    await apiRequest(`/admin/refunds/${r.id}/retry`, { method: 'POST', isAdmin: true });
                    setMsg(`Refund ${r.refundNumber} queued for retry`);
                    load();
                  }}
                  className="rounded border border-amber-400 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900"
                >
                  Retry Refund
                </button>
              )}
              {['PROCESSING', 'PENDING_APPROVAL', 'APPROVED'].includes(r.status) && (
                <div className="flex items-center gap-1">
                  <input
                    placeholder="Verified Gateway Ref..."
                    value={reconcileRefs[r.id] || ''}
                    onChange={(e) => setReconcileRefs({ ...reconcileRefs, [r.id]: e.target.value })}
                    className="rounded border border-slate-300 px-2 py-1 font-mono w-36"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      setErrMsg('');
                      try {
                        await apiRequest(`/admin/refunds/${r.id}/reconcile`, {
                          method: 'POST',
                          isAdmin: true,
                          body: JSON.stringify({ status: 'PROCESSED', gatewayRef: reconcileRefs[r.id] }),
                        });
                        setMsg(`Refund ${r.refundNumber} reconciled`);
                        load();
                      } catch (err: any) {
                        setErrMsg(err?.message || 'Reconciliation failed');
                      }
                    }}
                    className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white"
                  >
                    Confirm Ref
                  </button>
                </div>
              )}
              <div className="text-right ml-2">
                <p className="font-bold tabular-nums">{formatMoney(r.amount, r.currencyCode)}</p>
                <span className={`font-semibold ${r.status === 'PROCESSED' ? 'text-emerald-700' : r.status === 'FAILED' ? 'text-rose-700' : 'text-amber-700'}`}>
                  {r.status}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
