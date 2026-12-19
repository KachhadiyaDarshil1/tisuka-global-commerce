'use client';

import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

export function GlobalCommerceAdminModule() {
  const [data, setData] = useState<any>(null);
  const [translations, setTranslations] = useState<any[]>([]);
  const [toCode, setToCode] = useState('USD');
  const [rate, setRate] = useState('0.0119');
  const [cForm, setCForm] = useState({ code: '', name: '', defaultCurrency: 'USD', estimatedDutyRate: '5' });
  const [tForm, setTForm] = useState({ languageCode: 'hi', key: 'hero.cta', value: 'संग्रह देखें' });
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [editingTaxZone, setEditingTaxZone] = useState<any | null>(null);
  const [taxPreviewAmount, setTaxPreviewAmount] = useState('10000');
  const [expandedTaxZoneId, setExpandedTaxZoneId] = useState<string | null>(null);
  const [newTaxZone, setNewTaxZone] = useState({
    name: '',
    countryCode: 'US',
    stateCode: '',
    taxClass: 'STANDARD',
    rateName: '',
    rate: '',
    isCompound: false,
    isActive: true,
  });
  const [newRuleForm, setNewRuleForm] = useState<{ zoneId: string; taxClass: string; priority: string }>({
    zoneId: '',
    taxClass: 'STANDARD',
    priority: '1',
  });
  const [newRateForm, setNewRateForm] = useState<{ ruleId: string; name: string; rate: string; isCompound: boolean }>({
    ruleId: '',
    name: '',
    rate: '',
    isCompound: false,
  });
  const [previewInput, setPreviewInput] = useState({ country: 'IN', state: '', amount: '10000' });
  const [taxPreviewResult, setTaxPreviewResult] = useState<any>(null);
  const [plForm, setPlForm] = useState({
    name: '',
    currencyCode: 'USD',
    countryCode: '',
    regionCode: '',
    priority: '10',
    taxMode: 'TAX_EXCLUSIVE',
    startsAt: '',
    endsAt: '',
    isActive: true,
  });
  const [ppForm, setPpForm] = useState({
    priceListId: '',
    productId: '',
    variantId: '',
    price: '',
    mrp: '',
    startsAt: '',
    endsAt: '',
  });

  const load = () => {
    apiRequest('/admin/global-commerce', { isAdmin: true }).then(setData).catch(() => undefined);
    apiRequest('/admin/global-commerce/translations', { isAdmin: true }).then(setTranslations).catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{errMsg}</div>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/global-commerce/rates', {
            method: 'PUT',
            isAdmin: true,
            body: JSON.stringify({ fromCode: 'INR', toCode, rate: Number(rate) }),
          });
          setMsg(`Exchange rate INR → ${toCode} updated`);
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap gap-3 text-xs min-w-0"
      >
        <select value={toCode} onChange={(e) => setToCode(e.target.value)} className="min-w-0 w-full sm:w-auto rounded-lg border border-slate-300 px-3 py-2">
          {(data?.currencies || []).map((c: any) => <option key={c.code} value={c.code}>INR → {c.code}</option>)}
        </select>
        <input type="number" step="0.000001" value={rate} onChange={(e) => setRate(e.target.value)} className="min-w-0 flex-1 sm:flex-none rounded-lg border border-slate-300 px-3 py-2" />
        <button className="w-full sm:w-auto rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Update Exchange Rate</button>
      </form>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/global-commerce/countries', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify({ ...cForm, estimatedDutyRate: Number(cForm.estimatedDutyRate) }),
          });
          setCForm({ code: '', name: '', defaultCurrency: 'USD', estimatedDutyRate: '5' });
          setMsg('Country saved');
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-5 gap-2 text-xs min-w-0"
      >
        <input required maxLength={2} placeholder="ISO Code (CA, JP)" value={cForm.code} onChange={(e) => setCForm({ ...cForm, code: e.target.value.toUpperCase() })} className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 uppercase" />
        <input required placeholder="Country Name" value={cForm.name} onChange={(e) => setCForm({ ...cForm, name: e.target.value })} className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Currency (USD...)" value={cForm.defaultCurrency} onChange={(e) => setCForm({ ...cForm, defaultCurrency: e.target.value.toUpperCase() })} className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 uppercase" />
        <input required type="number" step="0.1" placeholder="Duty %" value={cForm.estimatedDutyRate} onChange={(e) => setCForm({ ...cForm, estimatedDutyRate: e.target.value })} className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white">+ Save Country</button>
      </form>

      <div className="grid md:grid-cols-2 gap-6 min-w-0">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2 text-xs min-w-0">
          <h2 className="font-bold text-sm">Active Countries & Duties</h2>
          {(data?.countries || []).map((c: any) => (
            <div key={c.code} className="flex flex-wrap justify-between gap-2 py-1.5 border-b border-slate-100">
              <span><strong>{c.name}</strong> ({c.code}) • {c.defaultCurrency}</span>
              <span>Est. Duty: {c.estimatedDutyRate}%</span>
            </div>
          ))}
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-sm">Regional Tax Zones (GST / VAT)</h2>
            <span className="text-[11px] text-slate-500">Historical order tax snapshots stay immutable</span>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErrMsg('');
              setMsg('');
              try {
                await apiRequest('/admin/global-commerce/tax-zones', {
                  method: 'POST',
                  isAdmin: true,
                  body: JSON.stringify({
                    name: newTaxZone.name.trim(),
                    countryCode: newTaxZone.countryCode.trim().toUpperCase(),
                    stateCode: newTaxZone.stateCode.trim().toUpperCase() || null,
                    isActive: Boolean(newTaxZone.isActive),
                    taxClass: newTaxZone.taxClass,
                    rateName: newTaxZone.rateName.trim() || undefined,
                    rate: newTaxZone.rate !== '' ? Number(newTaxZone.rate) : undefined,
                    isCompound: Boolean(newTaxZone.isCompound),
                  }),
                });
                setNewTaxZone({
                  name: '',
                  countryCode: 'US',
                  stateCode: '',
                  taxClass: 'STANDARD',
                  rateName: '',
                  rate: '',
                  isCompound: false,
                  isActive: true,
                });
                setMsg('Tax zone created');
                load();
              } catch (err: any) {
                setErrMsg(err?.message || 'Failed to create tax zone');
              }
            }}
            className="grid sm:grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
          >
            <input
              required
              placeholder="New Zone Name (e.g. California Tax)"
              value={newTaxZone.name}
              onChange={(e) => setNewTaxZone({ ...newTaxZone, name: e.target.value })}
              className="min-w-0 w-full sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <input
              required
              maxLength={2}
              placeholder="Country (US)"
              value={newTaxZone.countryCode}
              onChange={(e) => setNewTaxZone({ ...newTaxZone, countryCode: e.target.value.toUpperCase() })}
              className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 uppercase font-mono"
            />
            <input
              placeholder="State (optional e.g. CA)"
              value={newTaxZone.stateCode}
              onChange={(e) => setNewTaxZone({ ...newTaxZone, stateCode: e.target.value.toUpperCase() })}
              className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 uppercase font-mono"
            />
            <input
              placeholder="Initial Rate Label"
              value={newTaxZone.rateName}
              onChange={(e) => setNewTaxZone({ ...newTaxZone, rateName: e.target.value })}
              className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              placeholder="Initial Rate %"
              value={newTaxZone.rate}
              onChange={(e) => setNewTaxZone({ ...newTaxZone, rate: e.target.value })}
              className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={newTaxZone.isActive}
                    onChange={(e) => setNewTaxZone({ ...newTaxZone, isActive: e.target.checked })}
                  />
                  Active
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={newTaxZone.isCompound}
                    onChange={(e) => setNewTaxZone({ ...newTaxZone, isCompound: e.target.checked })}
                  />
                  Compound initial rate
                </label>
              </div>
              <button className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white">
                + Add Tax Zone
              </button>
            </div>
          </form>
          {(data?.taxZones || []).map((tz: any) =>
            editingTaxZone?.id === tz.id ? (
              <div key={tz.id} className="rounded-xl border border-amber-300 bg-amber-50/40 p-3 space-y-2">
                <div className="grid sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-500">Zone Name</label>
                    <input
                      value={editingTaxZone.zoneName}
                      onChange={(e) => setEditingTaxZone({ ...editingTaxZone, zoneName: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Country Code</label>
                    <input
                      maxLength={2}
                      value={editingTaxZone.countryCode}
                      onChange={(e) => setEditingTaxZone({ ...editingTaxZone, countryCode: e.target.value.toUpperCase() })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">State / Region (optional)</label>
                    <input
                      value={editingTaxZone.stateCode}
                      onChange={(e) => setEditingTaxZone({ ...editingTaxZone, stateCode: e.target.value.toUpperCase() })}
                      placeholder="All regions"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Rule Tax Class</label>
                    <select
                      value={editingTaxZone.taxClass}
                      onChange={(e) => setEditingTaxZone({ ...editingTaxZone, taxClass: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    >
                      <option value="STANDARD">STANDARD</option>
                      <option value="REDUCED">REDUCED</option>
                      <option value="ZERO">ZERO</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Tax Label</label>
                    <input
                      value={editingTaxZone.rateName}
                      onChange={(e) => setEditingTaxZone({ ...editingTaxZone, rateName: e.target.value })}
                      placeholder="e.g. GST 18%"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Rate (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      value={editingTaxZone.rate}
                      onChange={(e) => setEditingTaxZone({ ...editingTaxZone, rate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-1.5 font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(editingTaxZone.isActive)}
                      onChange={(e) => setEditingTaxZone({ ...editingTaxZone, isActive: e.target.checked })}
                    />
                    Zone Active
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setErrMsg('');
                        setMsg('');
                        const rateVal = Number(editingTaxZone.rate);
                        if (!editingTaxZone.zoneName.trim() || !editingTaxZone.rateName.trim() || rateVal < 0 || rateVal > 100) {
                          setErrMsg('Zone name, tax label, and rate percentage (0–100) are required.');
                          return;
                        }
                        try {
                          await apiRequest(`/admin/global-commerce/tax-zones/${tz.id}`, {
                            method: 'PUT',
                            isAdmin: true,
                            body: JSON.stringify({
                              zoneName: editingTaxZone.zoneName.trim(),
                              countryCode: editingTaxZone.countryCode.trim().toUpperCase(),
                              stateCode: editingTaxZone.stateCode.trim() || null,
                              isActive: Boolean(editingTaxZone.isActive),
                              taxClass: editingTaxZone.taxClass,
                              name: editingTaxZone.rateName.trim(),
                              rate: rateVal,
                            }),
                          });
                          setEditingTaxZone(null);
                          setMsg(`Tax zone ${editingTaxZone.zoneName.trim()} saved (future checkouts updated)`);
                          load();
                        } catch (err: any) {
                          setErrMsg(err?.message || 'Failed to update tax zone.');
                        }
                      }}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
                    >
                      Save Zone
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTaxZone(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600">
                    Preview on taxable amount:
                    <input
                      type="number"
                      min={0}
                      value={taxPreviewAmount}
                      onChange={(e) => setTaxPreviewAmount(e.target.value)}
                      className="ml-2 w-24 rounded border border-slate-300 px-2 py-0.5"
                    />
                  </span>
                  <span className="font-semibold text-slate-900">
                    Estimated Tax: {((Number(taxPreviewAmount || 0) * Number(editingTaxZone.rate || 0)) / 100).toFixed(2)} ({editingTaxZone.isActive ? 'Enabled' : 'Disabled'})
                  </span>
                </div>
              </div>
            ) : (
              <div key={tz.id} className="py-2 border-b border-slate-100 space-y-2">
                <div className="flex flex-wrap justify-between items-start gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">{tz.name}</span>
                    <span className="ml-1 text-slate-600">({tz.countryCode}{tz.stateCode ? `-${tz.stateCode}` : ''})</span>
                    <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-bold ${tz.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                      {tz.isActive ? 'ACTIVE' : 'DISABLED'}
                    </span>
                    <div className="space-y-0.5 mt-0.5">
                      {(tz.rules || []).length === 0 ? (
                        <p className="text-[11px] text-slate-500">No tax rules configured</p>
                      ) : (
                        (tz.rules || []).map((rl: any) => (
                          <p key={rl.id} className="text-[11px] text-slate-500">
                            {rl.taxClass || 'STANDARD'} (p{rl.priority ?? 0}) •{' '}
                            {(rl.rates || []).map((r: any) => `${r.name} (${r.rate}%${r.isCompound ? ' compound' : ''})`).join(' + ') || '0%'}
                          </p>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTaxZoneId(expandedTaxZoneId === tz.id ? null : tz.id)
                      }
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                    >
                      {expandedTaxZoneId === tz.id ? 'Hide Rules' : `Rules (${tz.rules?.length || 0})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrMsg('');
                        setEditingTaxZone({
                          id: tz.id,
                          zoneName: tz.name,
                          countryCode: tz.countryCode,
                          stateCode: tz.stateCode || '',
                          isActive: Boolean(tz.isActive),
                          taxClass: tz.rules?.[0]?.taxClass || 'STANDARD',
                          rateName: tz.rules?.[0]?.rates?.[0]?.name || 'Standard Tax',
                          rate: String(tz.rules?.[0]?.rates?.[0]?.rate ?? 0),
                        });
                      }}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                    >
                      Edit Zone
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/admin/global-commerce/tax-zones/${tz.id}`, {
                          method: 'DELETE',
                          isAdmin: true,
                        });
                        setMsg(`Deleted tax zone ${tz.name}`);
                        load();
                      }}
                      className="rounded border border-rose-200 px-2 py-1 font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {expandedTaxZoneId === tz.id && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                    <p className="font-semibold text-slate-800">Child Tax Rules & Compound Rates for {tz.name}</p>
                    {(tz.rules || []).map((rl: any) => (
                      <div key={rl.id} className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {rl.taxClass} <span className="text-slate-500">• Priority {rl.priority}</span>
                          </span>
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/admin/global-commerce/tax-rules/${rl.id}`, {
                                  method: 'PATCH',
                                  isAdmin: true,
                                  body: JSON.stringify({ priority: Number(rl.priority || 0) - 1 }),
                                });
                                load();
                              }}
                              className="rounded border border-slate-300 px-2 py-0.5 text-[10px]"
                            >
                              ▲ Priority
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/admin/global-commerce/tax-rules/${rl.id}`, {
                                  method: 'PATCH',
                                  isAdmin: true,
                                  body: JSON.stringify({ priority: Number(rl.priority || 0) + 1 }),
                                });
                                load();
                              }}
                              className="rounded border border-slate-300 px-2 py-0.5 text-[10px]"
                            >
                              ▼ Priority
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/admin/global-commerce/tax-rules/${rl.id}`, {
                                  method: 'DELETE',
                                  isAdmin: true,
                                });
                                setMsg('Tax rule removed');
                                load();
                              }}
                              className="rounded border border-rose-200 px-2 py-0.5 text-[10px] text-rose-700"
                            >
                              Delete Rule
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          {(rl.rates || []).map((rt: any) => (
                            <div key={rt.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-stone-50 px-2 py-1 rounded">
                              <span>
                                <strong>{rt.name}</strong> — {rt.rate}% {rt.isCompound ? '(Compound)' : '(Simple)'}
                              </span>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiRequest(`/admin/global-commerce/tax-rates/${rt.id}`, {
                                      method: 'PATCH',
                                      isAdmin: true,
                                      body: JSON.stringify({ isCompound: !rt.isCompound }),
                                    });
                                    load();
                                  }}
                                  className="text-sky-700 font-semibold hover:underline"
                                >
                                  Toggle Compound
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiRequest(`/admin/global-commerce/tax-rates/${rt.id}`, {
                                      method: 'DELETE',
                                      isAdmin: true,
                                    });
                                    load();
                                  }}
                                  className="text-rose-700 font-semibold hover:underline"
                                >
                                  Delete Rate
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <input
                            placeholder="Rate label (e.g. State Tax)"
                            value={newRateForm.ruleId === rl.id ? newRateForm.name : ''}
                            onChange={(e) => setNewRateForm({ ...newRateForm, ruleId: rl.id, name: e.target.value })}
                            className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-[11px]"
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            placeholder="%"
                            value={newRateForm.ruleId === rl.id ? newRateForm.rate : ''}
                            onChange={(e) => setNewRateForm({ ...newRateForm, ruleId: rl.id, rate: e.target.value })}
                            className="w-16 rounded border border-slate-300 px-2 py-1 text-[11px]"
                          />
                          <label className="flex items-center gap-1 text-[11px]">
                            <input
                              type="checkbox"
                              checked={newRateForm.ruleId === rl.id ? newRateForm.isCompound : false}
                              onChange={(e) => setNewRateForm({ ...newRateForm, ruleId: rl.id, isCompound: e.target.checked })}
                            />
                            Compound
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              if (newRateForm.ruleId !== rl.id || !newRateForm.name.trim()) return;
                              await apiRequest(`/admin/global-commerce/tax-rules/${rl.id}/rates`, {
                                method: 'POST',
                                isAdmin: true,
                                body: JSON.stringify({
                                  name: newRateForm.name.trim(),
                                  rate: Number(newRateForm.rate || 0),
                                  isCompound: Boolean(newRateForm.isCompound),
                                }),
                              });
                              setNewRateForm({ ruleId: '', name: '', rate: '', isCompound: false });
                              load();
                            }}
                            className="rounded bg-slate-900 px-2.5 py-1 font-semibold text-white text-[11px]"
                          >
                            + Add Rate
                          </button>
                        </div>
                      </div>
                    ))}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200">
                      <select
                        value={newRuleForm.zoneId === tz.id ? newRuleForm.taxClass : 'STANDARD'}
                        onChange={(e) => setNewRuleForm({ ...newRuleForm, zoneId: tz.id, taxClass: e.target.value })}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      >
                        <option value="STANDARD">STANDARD</option>
                        <option value="REDUCED">REDUCED</option>
                        <option value="ZERO">ZERO</option>
                      </select>
                      <input
                        type="number"
                        placeholder="Priority"
                        value={newRuleForm.zoneId === tz.id ? newRuleForm.priority : '1'}
                        onChange={(e) => setNewRuleForm({ ...newRuleForm, zoneId: tz.id, priority: e.target.value })}
                        className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const taxClass = newRuleForm.zoneId === tz.id ? newRuleForm.taxClass : 'STANDARD';
                          const priority = newRuleForm.zoneId === tz.id ? Number(newRuleForm.priority || 1) : 1;
                          await apiRequest(`/admin/global-commerce/tax-zones/${tz.id}/rules`, {
                            method: 'POST',
                            isAdmin: true,
                            body: JSON.stringify({ taxClass, priority }),
                          });
                          setMsg(`Added ${taxClass} rule to ${tz.name}`);
                          load();
                        }}
                        className="rounded bg-amber-600 px-2.5 py-1 font-semibold text-white text-[11px]"
                      >
                        + Add Rule
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ),
          )}

          {/* Server Tax Preview Calculator */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <p className="font-bold text-slate-800 text-[11px]">Country / State Tax Preview Simulator</p>
            <div className="flex flex-wrap gap-2">
              <input
                maxLength={2}
                placeholder="Country (IN)"
                value={previewInput.country}
                onChange={(e) => setPreviewInput({ ...previewInput, country: e.target.value.toUpperCase() })}
                className="w-20 rounded border border-slate-300 bg-white px-2 py-1 uppercase font-mono text-[11px]"
              />
              <input
                placeholder="State (optional)"
                value={previewInput.state}
                onChange={(e) => setPreviewInput({ ...previewInput, state: e.target.value.toUpperCase() })}
                className="w-28 rounded border border-slate-300 bg-white px-2 py-1 uppercase font-mono text-[11px]"
              />
              <input
                type="number"
                min="0"
                placeholder="Taxable Amt"
                value={previewInput.amount}
                onChange={(e) => setPreviewInput({ ...previewInput, amount: e.target.value })}
                className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = new URLSearchParams({
                    country: previewInput.country || 'IN',
                    amount: previewInput.amount || '100',
                    ...(previewInput.state ? { state: previewInput.state } : {}),
                  });
                  const r = await apiRequest(`/admin/global-commerce/tax-preview?${p.toString()}`, {
                    isAdmin: true,
                  });
                  setTaxPreviewResult(r);
                }}
                className="rounded bg-slate-900 px-3 py-1 font-semibold text-white text-[11px]"
              >
                Preview Tax
              </button>
            </div>
            {taxPreviewResult && (
              <div className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded p-2 space-y-0.5">
                <p>
                  <strong>Effective Rate:</strong> {taxPreviewResult.taxRatePct}% •{' '}
                  <strong>Tax Amount:</strong> {taxPreviewResult.estimatedTaxAmount} •{' '}
                  {taxPreviewResult.disabledAllZones
                    ? 'All zones disabled (0%)'
                    : taxPreviewResult.matchedZoneNames?.length > 0
                    ? `Matched: ${taxPreviewResult.matchedZoneNames.join(', ')}${taxPreviewResult.countryFallbackUsed ? ' (Country-wide fallback)' : ''}`
                    : 'Default fallback (18%)'}
                </p>
              </div>
            )}
          </div>

          {(data?.taxAuditLogs || []).length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <p className="font-semibold text-slate-700 text-[11px]">Recent Tax Zone Audit History</p>
              {(data.taxAuditLogs || []).slice(0, 5).map((log: any) => (
                <div key={log.id} className="flex justify-between text-[11px] text-slate-500">
                  <span>{log.actorEmail || 'Admin'} • {log.afterData?.name} ({log.afterData?.rate ?? 0}%)</span>
                  <span>{new Date(log.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4 text-xs min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-sm">Regional Price Lists & Scheduled Overrides</h2>
            <p className="text-[11px] text-slate-500">
              Precedence: Variant Override &gt; Product Override • Country &gt; Region &gt; Currency Default • Priority
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-600">
            {(data?.priceLists || []).length} lists • {(data?.productPrices || []).length} overrides
          </span>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErrMsg('');
            setMsg('');
            try {
              await apiRequest('/admin/global-commerce/price-lists', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({
                  name: plForm.name.trim(),
                  currencyCode: plForm.currencyCode.trim().toUpperCase(),
                  countryCode: plForm.countryCode.trim().toUpperCase() || null,
                  regionCode: plForm.regionCode.trim().toUpperCase() || null,
                  priority: Number(plForm.priority || 0),
                  taxMode: plForm.taxMode,
                  startsAt: plForm.startsAt ? new Date(plForm.startsAt).toISOString() : null,
                  endsAt: plForm.endsAt ? new Date(plForm.endsAt).toISOString() : null,
                  isActive: plForm.isActive,
                }),
              });
              setPlForm({
                name: '',
                currencyCode: 'USD',
                countryCode: '',
                regionCode: '',
                priority: '10',
                taxMode: 'TAX_EXCLUSIVE',
                startsAt: '',
                endsAt: '',
                isActive: true,
              });
              setMsg('Regional price list saved');
              load();
            } catch (err: any) {
              setErrMsg(err?.message || 'Failed to save price list');
            }
          }}
          className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 bg-slate-50 rounded-xl p-3 border border-slate-200"
        >
          <input
            required
            placeholder="Price List Name (e.g. US VIP)"
            value={plForm.name}
            onChange={(e) => setPlForm({ ...plForm, name: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          />
          <select
            value={plForm.currencyCode}
            onChange={(e) => setPlForm({ ...plForm, currencyCode: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            {(data?.currencies || []).map((c: any) => (
              <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>
            ))}
          </select>
          <input
            placeholder="Country ISO (optional e.g. US)"
            maxLength={2}
            value={plForm.countryCode}
            onChange={(e) => setPlForm({ ...plForm, countryCode: e.target.value.toUpperCase() })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 uppercase font-mono"
          />
          <select
            value={plForm.regionCode}
            onChange={(e) => setPlForm({ ...plForm, regionCode: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            <option value="">Any / Global Region</option>
            <option value="APAC">APAC</option>
            <option value="NA">NA (North America)</option>
            <option value="EU">EU (Europe)</option>
            <option value="EMEA">EMEA</option>
            <option value="MIDDLE_EAST">MIDDLE_EAST</option>
          </select>
          <select
            value={plForm.taxMode}
            onChange={(e) => setPlForm({ ...plForm, taxMode: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            <option value="TAX_EXCLUSIVE">Tax-Exclusive (Tax added at checkout)</option>
            <option value="TAX_INCLUSIVE">Tax-Inclusive (Tax embedded in price)</option>
          </select>
          <input
            type="number"
            placeholder="Priority (higher wins)"
            value={plForm.priority}
            onChange={(e) => setPlForm({ ...plForm, priority: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          />
          <input
            type="datetime-local"
            title="Start schedule"
            value={plForm.startsAt}
            onChange={(e) => setPlForm({ ...plForm, startsAt: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          />
          <button className="rounded-lg bg-slate-900 font-semibold text-white px-3 py-1.5">
            + Save Price List
          </button>
        </form>

        {(data?.priceLists || []).length > 0 && (
          <div className="space-y-1.5">
            {(data?.priceLists || []).map((pl: any) => (
              <div key={pl.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900">{pl.name}</span>
                  <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px]">{pl.currencyCode}</span>
                  {pl.countryCode && <span className="ml-1 rounded bg-sky-50 text-sky-800 px-1.5 py-0.5 text-[10px]">{pl.countryCode}</span>}
                  {pl.regionCode && <span className="ml-1 rounded bg-indigo-50 text-indigo-800 px-1.5 py-0.5 text-[10px]">{pl.regionCode}</span>}
                  <span className="ml-1 rounded bg-amber-50 text-amber-900 px-1.5 py-0.5 text-[10px]">{pl.taxMode}</span>
                  <span className="ml-1 text-[10px] text-slate-500">p{pl.priority} • {pl._count?.prices ?? 0} overrides</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/admin/global-commerce/price-lists/${pl.id}`, {
                      method: 'DELETE',
                      isAdmin: true,
                    });
                    setMsg(`Deleted price list ${pl.name}`);
                    load();
                  }}
                  className="text-[11px] font-semibold text-rose-700 hover:underline"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErrMsg('');
            setMsg('');
            try {
              await apiRequest('/admin/global-commerce/product-prices', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({
                  priceListId: ppForm.priceListId,
                  productId: ppForm.productId,
                  variantId: ppForm.variantId || null,
                  price: Number(ppForm.price),
                  mrp: Number(ppForm.mrp),
                  startsAt: ppForm.startsAt ? new Date(ppForm.startsAt).toISOString() : null,
                  endsAt: ppForm.endsAt ? new Date(ppForm.endsAt).toISOString() : null,
                }),
              });
              setPpForm({ priceListId: ppForm.priceListId, productId: '', variantId: '', price: '', mrp: '', startsAt: '', endsAt: '' });
              setMsg('Regional product price override saved');
              load();
            } catch (err: any) {
              setErrMsg(err?.message || 'Failed to save regional price override');
            }
          }}
          className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 bg-stone-50 rounded-xl p-3 border border-stone-200"
        >
          <select
            required
            value={ppForm.priceListId}
            onChange={(e) => setPpForm({ ...ppForm, priceListId: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            <option value="">Select Price List...</option>
            {(data?.priceLists || []).map((pl: any) => (
              <option key={pl.id} value={pl.id}>
                {pl.name} ({pl.currencyCode}{pl.countryCode ? `-${pl.countryCode}` : ''})
              </option>
            ))}
          </select>
          <select
            required
            value={ppForm.productId}
            onChange={(e) => setPpForm({ ...ppForm, productId: e.target.value, variantId: '' })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            <option value="">Select Product...</option>
            {(data?.products || []).map((p: any) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
          <select
            value={ppForm.variantId}
            onChange={(e) => setPpForm({ ...ppForm, variantId: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            <option value="">All / Product Default</option>
            {((data?.products || []).find((p: any) => p.id === ppForm.productId)?.variants || []).map((v: any) => (
              <option key={v.id} value={v.id}>
                {v.title} ({v.sku})
              </option>
            ))}
          </select>
          <div className="flex gap-1 min-w-0">
            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              placeholder="Price"
              value={ppForm.price}
              onChange={(e) => setPpForm({ ...ppForm, price: e.target.value })}
              className="min-w-0 w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
            />
            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              placeholder="MRP"
              value={ppForm.mrp}
              onChange={(e) => setPpForm({ ...ppForm, mrp: e.target.value })}
              className="min-w-0 w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
            />
          </div>
          <input
            type="datetime-local"
            title="Starts at"
            value={ppForm.startsAt}
            onChange={(e) => setPpForm({ ...ppForm, startsAt: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          />
          <input
            type="datetime-local"
            title="Ends at"
            value={ppForm.endsAt}
            onChange={(e) => setPpForm({ ...ppForm, endsAt: e.target.value })}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          />
          <button className="sm:col-span-2 rounded-lg bg-amber-600 font-semibold text-white px-3 py-1.5">
            + Set Regional Override Price
          </button>
        </form>

        {(data?.productPrices || []).length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-1.5 pr-2">Price List</th>
                  <th className="py-1.5 pr-2">Product / Variant</th>
                  <th className="py-1.5 pr-2">Price / MRP</th>
                  <th className="py-1.5 pr-2">Schedule</th>
                  <th className="py-1.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.productPrices || []).map((pp: any) => (
                  <tr key={pp.id}>
                    <td className="py-1.5 pr-2 font-semibold">{pp.priceList?.name} ({pp.priceList?.currencyCode})</td>
                    <td className="py-1.5 pr-2">{pp.product?.name}{pp.variant ? ` • ${pp.variant.title}` : ''}</td>
                    <td className="py-1.5 pr-2 tabular-nums">{Number(pp.price)} / MRP {Number(pp.mrp)}</td>
                    <td className="py-1.5 pr-2 text-slate-500">
                      {pp.startsAt ? new Date(pp.startsAt).toLocaleDateString() : 'Now'} – {pp.endsAt ? new Date(pp.endsAt).toLocaleDateString() : 'Always'}
                    </td>
                    <td className="py-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/admin/global-commerce/product-prices/${pp.id}`, {
                            method: 'DELETE',
                            isAdmin: true,
                          });
                          setMsg('Regional price override removed');
                          load();
                        }}
                        className="text-rose-700 font-semibold hover:underline"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(data?.priceHistory || []).length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-1">
            <p className="font-semibold text-slate-700 text-[11px]">Price Change & Regional Pricing Audit History</p>
            {(data.priceHistory || []).slice(0, 6).map((log: any) => (
              <div key={log.id} className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  {log.actorEmail || 'Admin'} • {log.action} • {log.afterData?.productSku || log.afterData?.name || log.resourceId}
                </span>
                <span>{new Date(log.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/global-commerce/translations', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify(tForm),
          });
          setMsg('Translation saved');
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 text-xs"
      >
        <h3 className="font-bold text-sm">Storefront Translations ({translations.length})</h3>
        <div className="grid sm:grid-cols-4 gap-2">
          <select value={tForm.languageCode} onChange={(e) => setTForm({ ...tForm, languageCode: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
            {(data?.languages || []).map((l: any) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
          <input required placeholder="Key (e.g. hero.cta)" value={tForm.key} onChange={(e) => setTForm({ ...tForm, key: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 font-mono" />
          <input required placeholder="Translated Value" value={tForm.value} onChange={(e) => setTForm({ ...tForm, value: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">Save Translation</button>
        </div>
      </form>
    </div>
  );
}

export function StaffRbacAdminModule({ mode = 'staff' }: { mode?: 'staff' | 'roles' }) {
  const [data, setData] = useState<any>({ staff: [], roles: [], permissions: [] });
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [selectedRole, setSelectedRole] = useState<any>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [ovPermId, setOvPermId] = useState('');
  const [ovAllow, setOvAllow] = useState(true);
  const [ovReason, setOvReason] = useState('');
  const [customRoleName, setCustomRoleName] = useState('');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const load = () => {
    apiRequest('/admin/staff', { isAdmin: true })
      .then((d) => {
        setData(d);
        if (d.roles?.length > 0 && !roleId) setRoleId(d.roles[0].id);
        if (d.roles?.length > 0 && !selectedRole) setSelectedRole(d.roles[0]);
        if (d.permissions?.length > 0 && !ovPermId) setOvPermId(d.permissions[0].id);
        if (d.staff?.length > 0 && !selectedStaffId) setSelectedStaffId(d.staff[0].id);
      })
      .catch(() => undefined);
  };
  useEffect(load, []);

  if (mode === 'roles') {
    const activePermIds = new Set((selectedRole?.permissions || []).map((rp: any) => rp.permissionId));
    return (
      <div className="space-y-6">
        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/admin/roles', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({ name: customRoleName, permissionIds: [] }),
            });
            setCustomRoleName('');
            setMsg('Custom role created');
            load();
          }}
          className="rounded-2xl bg-white border border-slate-200 p-4 flex gap-3 text-xs"
        >
          <input required placeholder="New Custom Role Name" value={customRoleName} onChange={(e) => setCustomRoleName(e.target.value)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">+ Create Custom Role</button>
        </form>

        <div className="grid md:grid-cols-12 gap-6 text-xs">
          <div className="md:col-span-4 rounded-2xl bg-white border border-slate-200 p-4 space-y-1">
            <h2 className="font-bold text-sm mb-2">Roles ({data.roles.length})</h2>
            {data.roles.map((r: any) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRole(r)}
                className={`w-full text-left rounded-lg px-3 py-2 font-medium flex justify-between ${selectedRole?.id === r.id ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'}`}
              >
                <span>{r.name}</span>
                <span>{r.permissions?.length || 0}</span>
              </button>
            ))}
          </div>

          {selectedRole && (
            <div className="md:col-span-8 rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-sm">Permission Matrix: {selectedRole.name}</h3>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/admin/roles/${selectedRole.id}/permissions`, {
                      method: 'PUT',
                      isAdmin: true,
                      body: JSON.stringify({ permissionIds: Array.from(activePermIds) }),
                    });
                    setMsg(`Permissions updated for ${selectedRole.name}`);
                    load();
                  }}
                  className="rounded-lg bg-amber-600 px-4 py-1.5 font-semibold text-white"
                >
                  Save Permissions
                </button>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {data.permissions.map((perm: any) => {
                  const checked = activePermIds.has(perm.id);
                  return (
                    <label key={perm.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? selectedRole.permissions.filter((rp: any) => rp.permissionId !== perm.id)
                            : [...(selectedRole.permissions || []), { permissionId: perm.id, permission: perm }];
                          setSelectedRole({ ...selectedRole, permissions: next });
                        }}
                      />
                      <span className="font-mono text-[11px]">{perm.key}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const selectedStaff = (data.staff || []).find((s: any) => s.id === selectedStaffId) || null;
  const sensitiveKeys = new Set([
    'staff.manage',
    'roles.manage',
    'settings.manage',
    'payments.reconcile',
    'orders.refund',
    'refunds.approve',
    'security.manage',
    'backups.manage',
  ]);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{errMsg}</div>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setErrMsg('');
          try {
            await apiRequest('/admin/staff', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({ email, fullName, password, roleId }),
            });
            setEmail('');
            setFullName('');
            setPassword('');
            setMsg('Staff member added');
            load();
          } catch (err: any) {
            setErrMsg(err?.message || 'Failed to add staff member.');
          }
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-5 gap-2 text-xs"
      >
        <input required placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input type="email" required placeholder="Staff Email" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input type="password" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <select value={roleId} onChange={(e) => setRoleId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
          {data.roles.map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">+ Add Staff</button>
      </form>

      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2 text-xs">
        <h2 className="font-bold text-sm">Admin & Staff Accounts</h2>
        {data.staff.map((s: any) => (
          <div key={s.id} className={`py-2.5 px-2 rounded-lg border-b border-slate-100 flex flex-wrap justify-between items-center gap-2 ${selectedStaffId === s.id ? 'bg-amber-50/50' : ''}`}>
            <div>
              <p className="font-semibold">
                {s.fullName}{' '}
                {!s.isActive && <span className="text-rose-600">(Disabled)</span>}
                {(s.permissionOverrides?.length || 0) > 0 && (
                  <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                    {s.permissionOverrides.length} Override{s.permissionOverrides.length === 1 ? '' : 's'}
                  </span>
                )}
              </p>
              <p className="text-slate-500">{s.email} • {s.roles?.map((r: any) => r.role.name).join(', ')}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setErrMsg('');
                  setSelectedStaffId(s.id);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold hover:bg-slate-50"
              >
                Manage Overrides
              </button>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/admin/staff/${s.id}`, {
                    method: 'PATCH',
                    isAdmin: true,
                    body: JSON.stringify({ isActive: !s.isActive }),
                  });
                  load();
                }}
                className="rounded-lg border border-slate-300 px-3 py-1 font-semibold"
              >
                {s.isActive ? 'Suspend' : 'Activate'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {selectedStaff && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-sm">
                Per-User Permission Overrides — {selectedStaff.fullName} ({selectedStaff.email})
              </h3>
              <p className="text-[11px] text-slate-500">
                Overrides apply immediately on the backend session guard. Staff cannot modify their own permissions or escalate beyond their own scope.
              </p>
            </div>
            {selectedStaff.isSuperAdmin && (
              <span className="rounded-full bg-slate-900 px-3 py-1 text-[10px] font-bold text-amber-300">
                SUPER ADMIN (All Role Permissions Enforced)
              </span>
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErrMsg('');
              setMsg('');
              const perm = (data.permissions || []).find((p: any) => p.id === ovPermId);
              if (perm && (sensitiveKeys.has(perm.key) || selectedStaff.isSuperAdmin)) {
                const ok = typeof window !== 'undefined'
                  ? window.confirm(`Confirm sensitive ${ovAllow ? 'GRANT' : 'DENY'} override for "${perm.key}" on ${selectedStaff.email}?`)
                  : true;
                if (!ok) return;
              }
              try {
                await apiRequest(`/admin/staff/${selectedStaff.id}/overrides`, {
                  method: 'PUT',
                  isAdmin: true,
                  body: JSON.stringify({
                    permissionId: ovPermId,
                    allow: ovAllow,
                    reason: ovReason.trim() || undefined,
                  }),
                });
                setOvReason('');
                setMsg(`Permission override ${ovAllow ? 'granted' : 'denied'} for ${selectedStaff.email}`);
                load();
              } catch (err: any) {
                setErrMsg(err?.message || 'Permission override rejected by backend RBAC guard.');
              }
            }}
            className="grid sm:grid-cols-4 gap-2"
          >
            <select
              value={ovPermId}
              onChange={(e) => setOvPermId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
            >
              {(data.permissions || []).map((p: any) => (
                <option key={p.id} value={p.id}>{p.key}</option>
              ))}
            </select>
            <select
              value={ovAllow ? 'GRANT' : 'DENY'}
              onChange={(e) => setOvAllow(e.target.value === 'GRANT')}
              className="rounded-lg border border-slate-300 px-3 py-2 font-semibold"
            >
              <option value="GRANT">GRANT (+ Allow)</option>
              <option value="DENY">DENY (- Revoke)</option>
            </select>
            <input
              placeholder="Audit reason (optional)"
              value={ovReason}
              onChange={(e) => setOvReason(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <button className="rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white">
              Apply Override
            </button>
          </form>

          <div className="grid md:grid-cols-3 gap-4">
            <div className="rounded-xl bg-slate-50 p-3 space-y-2">
              <p className="font-bold text-slate-800">Inherited Role Permissions ({(selectedStaff.inheritedPermissionKeys || []).length})</p>
              <div className="flex flex-wrap gap-1">
                {(selectedStaff.inheritedPermissionKeys || []).map((k: string) => (
                  <span key={k} className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono text-[10px]">
                    {k}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3 space-y-2">
              <p className="font-bold text-slate-800">Active Individual Overrides ({(selectedStaff.permissionOverrides || []).length})</p>
              {(selectedStaff.permissionOverrides || []).length === 0 ? (
                <p className="text-slate-500">No per-user overrides set.</p>
              ) : (
                <div className="space-y-1.5">
                  {(selectedStaff.permissionOverrides || []).map((ov: any) => (
                    <div key={ov.id} className="rounded bg-white border border-slate-200 p-2 flex justify-between items-start gap-2">
                      <div>
                        <span className={`font-mono font-bold ${ov.allow ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {ov.allow ? '+GRANT' : '-DENY'} {ov.permission?.key}
                        </span>
                        {ov.reason && <p className="text-[10px] text-slate-500">Reason: {ov.reason}</p>}
                        <p className="text-[10px] text-slate-400">Set: {new Date(ov.createdAt).toLocaleString()}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setErrMsg('');
                          try {
                            await apiRequest(`/admin/staff/${selectedStaff.id}/overrides/${ov.permissionId}`, {
                              method: 'DELETE',
                              isAdmin: true,
                            });
                            setMsg(`Removed override ${ov.permission?.key}`);
                            load();
                          } catch (err: any) {
                            setErrMsg(err?.message || 'Failed to remove override.');
                          }
                        }}
                        className="text-rose-600 font-semibold hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 p-3 space-y-2">
              <p className="font-bold text-slate-800">Effective Permissions ({(selectedStaff.effectivePermissionKeys || []).length})</p>
              <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto">
                {(selectedStaff.effectivePermissionKeys || []).map((k: string) => (
                  <span key={k} className="rounded bg-emerald-50 border border-emerald-200 text-emerald-900 px-1.5 py-0.5 font-mono text-[10px]">
                    {k}
                  </span>
                ))}
              </div>
              {(selectedStaff.overrideHistory || []).length > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1">
                  <p className="font-semibold text-[10px] text-slate-600">Recent Override Audit Trail</p>
                  {(selectedStaff.overrideHistory || []).slice(0, 4).map((h: any) => (
                    <p key={h.id} className="text-[10px] text-slate-500">
                      {h.actorEmail || 'Admin'} • {h.action} ({h.afterData?.permissionKey || h.beforeData?.permissionKey}) • {new Date(h.createdAt).toLocaleString()}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function IntegrationsAdminModule() {
  const [data, setData] = useState<any>({ integrations: [], webhooks: [] });
  const [selectedCode, setSelectedCode] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [copiedWh, setCopiedWh] = useState(false);
  const [copiedSrWh, setCopiedSrWh] = useState(false);
  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [msg, setMsg] = useState('');

  const razorpayWebhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/v1/payments/webhook/razorpay`
      : 'https://tisuka.store/api/v1/payments/webhook/razorpay';
  const shiprocketWebhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/v1/courier-events/track`
      : 'https://tisuka.store/api/v1/courier-events/track';

  const load = () => {
    apiRequest('/admin/integrations', { isAdmin: true }).then(setData).catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">{msg}</div>}
      {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">{errMsg}</div>}
      <div className="rounded-2xl bg-[#fdf4fb] border border-[#f2cceb] p-4 text-xs text-slate-700 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-[#7d186b]">Razorpay Live & Test Setup (100% Prepaid Only)</p>
          <button
            type="button"
            onClick={() => {
              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                navigator.clipboard.writeText(razorpayWebhookUrl);
                setCopiedWh(true);
                setTimeout(() => setCopiedWh(false), 2000);
              }
            }}
            className="rounded-lg bg-white border border-[#e6b3dd] px-3 py-1 font-semibold text-[#7d186b] hover:bg-[#faf0f8]"
          >
            {copiedWh ? 'Copied Webhook URL!' : 'Copy Webhook URL'}
          </button>
        </div>
        <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-600">
          <li>In Razorpay Dashboard &rarr; <strong>Account &amp; Settings &rarr; API Keys</strong>, generate a Key ID (<code className="bg-white px-1 rounded">rzp_test_...</code> or <code className="bg-white px-1 rounded">rzp_live_...</code>) and Key Secret.</li>
          <li>Click <strong>Configure Keys</strong> on the <strong>Razorpay</strong> card below, save your keys, then click <strong>Test &amp; Enable</strong> to validate credentials with Razorpay API.</li>
          <li>In Razorpay &rarr; <strong>Webhooks</strong>, add <code className="bg-white px-1.5 py-0.5 rounded break-all">{razorpayWebhookUrl}</code> for <code className="bg-white px-1 rounded">payment.captured</code>, <code className="bg-white px-1 rounded">payment.failed</code>, <code className="bg-white px-1 rounded">order.paid</code>, and <code className="bg-white px-1 rounded">refund.processed</code>, and save the Webhook Secret below.</li>
        </ol>
      </div>
      <div className="rounded-2xl bg-sky-50/70 border border-sky-200 p-4 text-xs text-slate-700 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-sky-900">Shiprocket Logistics Push Setup (Prepaid Shipping &amp; AWB)</p>
          <button
            type="button"
            onClick={() => {
              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                navigator.clipboard.writeText(shiprocketWebhookUrl);
                setCopiedSrWh(true);
                setTimeout(() => setCopiedSrWh(false), 2000);
              }
            }}
            className="rounded-lg bg-white border border-sky-300 px-3 py-1 font-semibold text-sky-900 hover:bg-sky-100"
          >
            {copiedSrWh ? 'Copied Shiprocket Webhook!' : 'Copy Shiprocket Webhook URL'}
          </button>
        </div>
        <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-600">
          <li>In Shiprocket Dashboard &rarr; <strong>Settings &rarr; API &rarr; Configure API User</strong>, create an API User Email &amp; Password (different from your main dashboard login).</li>
          <li>Click <strong>Configure Keys</strong> on <strong>Shiprocket Logistics</strong> below, enter API User Email, Password, your Shiprocket Pickup Location nickname (e.g. <code className="bg-white px-1 rounded">Primary</code>), and save.</li>
          <li>Click <strong>Test &amp; Enable</strong> to verify authentication &amp; sync your Pickup Locations. In Shiprocket Webhooks, paste <code className="bg-white px-1.5 py-0.5 rounded break-all">{shiprocketWebhookUrl}</code> (neutral path required by Shiprocket) and match the optional <code className="bg-white px-1 rounded">x-api-key</code> Webhook Token saved below.</li>
        </ol>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.integrations.map((integ: any) => (
          <div key={integ.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 text-xs">
            <div className="flex justify-between items-start gap-2">
              <div>
                <p className="font-bold text-slate-900">{integ.name}</p>
                <p className="text-[11px] text-slate-400">{integ.category}</p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${integ.isEnabled ? 'bg-emerald-100 text-emerald-800' : integ.status === 'ERROR' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'}`}>
                {integ.status}
              </span>
            </div>
            {Array.isArray(integ.credentials) && integ.credentials.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-500">
                {integ.credentials.map((cr: any) => (
                  <span key={cr.keyName} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                    {cr.keyName}: {cr.maskedPreview}
                  </span>
                ))}
              </div>
            )}
            {integ.config?.pickupLocation && (
              <p className="text-[11px] text-emerald-700 font-medium">
                Pickup Location: {integ.config.pickupLocation}
              </p>
            )}
            {integ.lastError && (
              <p className="rounded-lg bg-rose-50 border border-rose-200 p-2 text-[11px] text-rose-700">
                {integ.lastError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCode(integ.code);
                  setApiKey('');
                  setApiSecret('');
                  setWebhookSecret('');
                  setPickupLocation('');
                  setErrMsg('');
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold"
              >
                Configure Keys
              </button>
              <button
                type="button"
                onClick={async () => {
                  setErrMsg('');
                  setMsg('');
                  try {
                    await apiRequest(`/admin/integrations/${integ.code}/toggle`, {
                      method: 'POST',
                      isAdmin: true,
                      body: JSON.stringify({ enable: !integ.isEnabled }),
                    });
                    setMsg(`${integ.name} updated`);
                    load();
                  } catch (e: any) {
                    setErrMsg(e.message);
                  }
                }}
                className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
              >
                {integ.isEnabled ? 'Disable' : 'Test & Enable'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {selectedCode && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingCreds(true);
            setErrMsg('');
            setMsg('');
            try {
              const credentials: Record<string, string> = {};
              if (apiKey.trim()) credentials.apiKey = apiKey.trim();
              if (apiSecret.trim()) credentials.apiSecret = apiSecret.trim();
              if (webhookSecret.trim()) credentials.webhookSecret = webhookSecret.trim();
              if (pickupLocation.trim()) credentials.pickupLocation = pickupLocation.trim();
              if (Object.keys(credentials).length === 0) {
                setErrMsg('Please fill at least one field to update.');
                setSavingCreds(false);
                return;
              }
              await apiRequest(`/admin/integrations/${selectedCode}/credentials`, {
                method: 'PUT',
                isAdmin: true,
                body: JSON.stringify({ credentials }),
              });
              setApiKey('');
              setApiSecret('');
              setWebhookSecret('');
              setPickupLocation('');
              setSelectedCode('');
              setMsg(`Encrypted AES-256-GCM credentials saved for ${selectedCode}. Click "Test & Enable" to activate.`);
              load();
            } catch (err: any) {
              setErrMsg(err?.message || `Failed to save credentials for ${selectedCode}`);
            } finally {
              setSavingCreds(false);
            }
          }}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 max-w-lg text-xs"
        >
          {(() => {
            const hasSaved = Boolean(
              data.integrations.find((i: any) => i.code === selectedCode)?.credentials?.length,
            );
            return (
              <>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-sm">Configure {selectedCode} Credentials</h3>
            <button
              type="button"
              onClick={() => {
                setSelectedCode('');
                setApiKey('');
                setApiSecret('');
                setWebhookSecret('');
              }}
              className="text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>
          <input
            required={!hasSaved}
            autoComplete="off"
            name={`${selectedCode.toLowerCase()}_api_key`}
            placeholder={
              (selectedCode === 'RAZORPAY'
                ? 'Razorpay Key ID (rzp_test_... or rzp_live_...)'
                : selectedCode === 'SHIPROCKET'
                  ? 'Shiprocket API User Email'
                  : 'API Key / Client ID') + (hasSaved ? ' (optional — leave blank to keep existing)' : '')
            }
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            required={!hasSaved}
            type="password"
            autoComplete="new-password"
            name={`${selectedCode.toLowerCase()}_api_secret`}
            placeholder={
              (selectedCode === 'RAZORPAY'
                ? 'Razorpay Key Secret'
                : selectedCode === 'SHIPROCKET'
                  ? 'Shiprocket API User Password'
                  : 'API Secret / Signing Key') + (hasSaved ? ' (optional — leave blank to keep existing)' : '')
            }
            value={apiSecret}
            onChange={(e) => setApiSecret(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
              </>
            );
          })()}
          {selectedCode === 'SHIPROCKET' && (
            <input
              autoComplete="off"
              name="shiprocket_pickup_location"
              placeholder="Shiprocket Pickup Location Nickname (Optional, default: Primary)"
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          )}
          {selectedCode === 'SHIPROCKET' && (
            <div className="space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  autoComplete="off"
                  name="shiprocket_webhook_token"
                  placeholder="Webhook Token (x-api-key) — must match Shiprocket Token box"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const rand = `tk_${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 8)}`;
                    setWebhookSecret(rand);
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100 shrink-0"
                >
                  Generate
                </button>
              </div>
              <p className="text-[10px] text-slate-500">
                Paste this exact same token into Shiprocket &rarr; Settings &rarr; Webhooks &rarr; Token field. Never use your Shiprocket password here.
              </p>
            </div>
          )}
          {selectedCode === 'RAZORPAY' && (
            <input
              type="password"
              autoComplete="new-password"
              name="razorpay_webhook_secret"
              placeholder="Razorpay Webhook Secret (Optional, recommended for live webhooks)"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          )}
          <button
            disabled={savingCreds}
            className="rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {savingCreds ? 'Saving...' : 'Encrypt & Save Credentials'}
          </button>
        </form>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
        <h3 className="font-bold text-sm">Outbound Webhook Endpoints</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/admin/webhooks', {
              method: 'POST',
              isAdmin: true,
              body: JSON.stringify({ name: whName, url: whUrl, events: ['order.confirmed', 'payment.captured'] }),
            });
            setWhName('');
            setWhUrl('');
            load();
          }}
          className="flex flex-wrap gap-2"
        >
          <input required placeholder="Webhook Name" value={whName} onChange={(e) => setWhName(e.target.value)} className="min-w-0 w-full sm:w-auto rounded-lg border border-slate-300 px-3 py-2" />
          <input required type="url" placeholder="https://erp.example.com/webhook" value={whUrl} onChange={(e) => setWhUrl(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" />
          <button className="w-full sm:w-auto rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">+ Add Webhook</button>
        </form>
        {data.webhooks.map((w: any) => (
          <div key={w.id} className="flex flex-wrap justify-between items-center gap-2 py-2 border-b border-slate-100">
            <span className="min-w-0 break-all">
              <strong>{w.name}</strong> — <span className="font-mono">{w.url}</span>
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await apiRequest(`/admin/webhooks/${w.id}/test`, {
                    method: 'POST',
                    isAdmin: true,
                    body: JSON.stringify({ event: 'webhook.test' }),
                  });
                  setMsg(
                    res.success
                      ? `Webhook test delivered (HTTP ${res.statusCode})`
                      : `Delivery failed (attempt #${res.attempts}): ${res.errorMessage || 'HTTP error'}`,
                  );
                  load();
                }}
                className="rounded border border-slate-300 px-2 py-0.5 font-semibold hover:bg-slate-50"
              >
                Test Dispatch
              </button>
              <button type="button" onClick={async () => { await apiRequest(`/admin/webhooks/${w.id}`, { method: 'DELETE', isAdmin: true }); load(); }} className="text-rose-600 font-semibold">Delete</button>
            </div>
          </div>
        ))}

        {(data?.webhookDeliveries || []).length > 0 && (
          <div className="pt-2 space-y-1.5">
            <p className="font-bold text-slate-800">Outgoing Webhook Deliveries ({data.webhookDeliveries.length})</p>
            {(data.webhookDeliveries || []).slice(0, 12).map((d: any) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 border border-slate-200">
                <div className="min-w-0">
                  <span className="font-semibold">{d.endpoint?.name || d.event}</span>
                  <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-bold ${d.success ? 'bg-emerald-100 text-emerald-800' : d.isDeadLetter ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'}`}>
                    {d.success ? `DELIVERED (${d.statusCode})` : d.isDeadLetter ? 'DEAD_LETTER' : `FAILED (${d.attempts}/3)`}
                  </span>
                  {d.errorMessage && <span className="ml-2 text-rose-700">{d.errorMessage}</span>}
                </div>
                {!d.success && (
                  <button
                    type="button"
                    onClick={async () => {
                      const retried = await apiRequest(`/admin/webhooks/deliveries/${d.id}/retry`, {
                        method: 'POST',
                        isAdmin: true,
                      });
                      setMsg(retried.success ? 'Webhook retry succeeded' : `Retry failed: ${retried.errorMessage}`);
                      load();
                    }}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold hover:bg-slate-100"
                  >
                    Retry
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {(data?.inboundWebhooks || []).length > 0 && (
          <div className="pt-2 space-y-1.5">
            <p className="font-bold text-slate-800">Inbound Payment & Courier Webhook Log ({data.inboundWebhooks.length})</p>
            {(data.inboundWebhooks || []).slice(0, 12).map((iw: any) => (
              <div key={iw.id} className="flex flex-wrap justify-between gap-2 text-[11px] border-b border-slate-100 py-1">
                <span>
                  <span className="font-mono font-semibold">{iw.provider}</span> ({iw.category}) •{' '}
                  <span className="font-mono text-slate-500">{iw.eventId}</span>
                </span>
                <span className={`font-semibold ${iw.status === 'PROCESSED' ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {iw.status} • Sig: {iw.signatureValid ? 'HMAC_OK' : 'INVALID'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SystemSettingsAdminModule() {
  const [settings, setSettings] = useState<any[]>([]);
  const [flags, setFlags] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => {
    apiRequest(`/admin/settings?search=${encodeURIComponent(search)}`, { isAdmin: true })
      .then((list) => {
        setSettings(list || []);
        const drafts: Record<string, string> = {};
        for (const s of list || []) {
          if (typeof s.value !== 'boolean') drafts[s.key] = String(s.value);
        }
        setDraftValues(drafts);
      })
      .catch(() => undefined);
    apiRequest('/admin/feature-flags', { isAdmin: true }).then(setFlags).catch(() => undefined);
    apiRequest('/admin/approvals', { isAdmin: true }).then(setApprovals).catch(() => undefined);
  };
  useEffect(load, [search]);

  return (
    <div className="space-y-4">
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Global Settings Search (e.g. prepaid, maintenance, tax, shipping)..."
        className="w-full max-w-md rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs"
      />
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        {settings.map((s) => (
          <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="max-w-xl">
              <p className="font-bold text-slate-900">{s.name} <span className="font-mono text-slate-400">({s.key})</span></p>
              <p className="text-slate-500">{s.description}</p>
            </div>
            <div className="flex items-center gap-2">
              {typeof s.value === 'boolean' ? (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiRequest(`/admin/settings/${s.key}`, {
                        method: 'PUT',
                        isAdmin: true,
                        body: JSON.stringify({ value: !s.value }),
                      });
                      setMsg(`Updated ${s.key}`);
                      load();
                    } catch (e: any) {
                      setMsg(e.message);
                    }
                  }}
                  className={`rounded-lg px-3 py-1.5 font-semibold ${s.value ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-800'}`}
                >
                  {s.value ? 'ENABLED' : 'DISABLED'}
                </button>
              ) : (
                <>
                  <input
                    value={draftValues[s.key] ?? ''}
                    onChange={(e) => setDraftValues({ ...draftValues, [s.key]: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono w-56"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const raw = draftValues[s.key];
                      const parsed = typeof s.value === 'number' ? Number(raw) : raw;
                      await apiRequest(`/admin/settings/${s.key}`, {
                        method: 'PUT',
                        isAdmin: true,
                        body: JSON.stringify({ value: parsed }),
                      });
                      setMsg(`Saved ${s.key}`);
                      load();
                    }}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
                  >
                    Save
                  </button>
                </>
              )}
              {s.previousVal !== null && s.previousVal !== undefined && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/admin/settings/${s.key}/rollback`, { method: 'POST', isAdmin: true });
                    setMsg(`Rolled back ${s.key}`);
                    load();
                  }}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-600"
                >
                  Rollback
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Approval Workflows Queue */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
        <h2 className="font-bold text-sm">Enterprise Approval Workflows ({approvals.length})</h2>
        {approvals.length === 0 ? (
          <p className="text-slate-500">No pending approval requests.</p>
        ) : (
          approvals.map((a) => (
            <div key={a.id} className="flex justify-between items-center py-2 border-b border-slate-100">
              <span><strong>{a.actionType}</strong> on {a.resourceId} by {a.requester?.email} ({a.status})</span>
              {a.status === 'PENDING' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/admin/approvals/${a.id}/decide`, { method: 'POST', isAdmin: true, body: JSON.stringify({ decision: 'APPROVED' }) });
                      setMsg('Approval granted');
                      load();
                    }}
                    className="rounded bg-emerald-700 px-3 py-1 text-white font-semibold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/admin/approvals/${a.id}/decide`, { method: 'POST', isAdmin: true, body: JSON.stringify({ decision: 'REJECTED' }) });
                      setMsg('Approval rejected');
                      load();
                    }}
                    className="rounded border border-rose-300 px-3 py-1 text-rose-700 font-semibold"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Feature Flags */}
      {flags.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2 text-xs">
          <h2 className="font-bold text-sm">Feature Switches</h2>
          {flags.map((f) => (
            <div key={f.key} className="flex justify-between items-center py-1.5 border-b border-slate-100">
              <span><strong>{f.name}</strong> ({f.key})</span>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/admin/feature-flags/${f.key}`, { method: 'PUT', isAdmin: true, body: JSON.stringify({ isEnabled: !f.isEnabled }) });
                  load();
                }}
                className={`rounded px-2.5 py-1 font-semibold ${f.isEnabled ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'}`}
              >
                {f.isEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SecurityAuditBackupHealthModule({ mode }: { mode: 'security' | 'audit' | 'backups' | 'health' | 'reports' }) {
  const [audits, setAudits] = useState<any[]>([]);
  const [backups, setBackups] = useState<any[]>([]);
  const [health, setHealth] = useState<any>(null);
  const [jobsData, setJobsData] = useState<any>(null);
  const [reports, setReports] = useState<any>(null);
  const [reportDays, setReportDays] = useState('30');
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [reportsErr, setReportsErr] = useState('');
  const [mfaSetup, setMfaSetup] = useState<any>(null);
  const [totpCode, setTotpCode] = useState('');
  const [msg, setMsg] = useState('');

  const loadReports = (custom?: { days?: string; from?: string; to?: string }) => {
    setReportsErr('');
    const p = new URLSearchParams();
    const f = custom?.from ?? reportFrom;
    const t = custom?.to ?? reportTo;
    const d = custom?.days ?? reportDays;
    if (f && t) {
      p.set('from', f);
      p.set('to', t);
    } else if (d) {
      p.set('days', d);
    }
    apiRequest(`/admin/reports?${p.toString()}`, { isAdmin: true })
      .then(setReports)
      .catch((err: any) => setReportsErr(err?.message || 'Unable to load reports'));
  };

  const load = () => {
    if (mode === 'audit') apiRequest('/admin/audit-logs', { isAdmin: true }).then(setAudits).catch(() => undefined);
    if (mode === 'backups') apiRequest('/admin/backups', { isAdmin: true }).then(setBackups).catch(() => undefined);
    if (mode === 'health' || mode === 'security') apiRequest('/admin/health', { isAdmin: true }).then(setHealth).catch(() => undefined);
    if (mode === 'health') apiRequest('/admin/jobs', { isAdmin: true }).then(setJobsData).catch(() => undefined);
    if (mode === 'reports') loadReports();
  };
  useEffect(load, [mode]);

  if (mode === 'reports') {
    const rev = reports?.revenueOverview || {};
    const ord = reports?.orderOverview || {};
    const pay = reports?.paymentBreakdown || {};
    const ref = reports?.refundAnalysis || {};
    const ship = reports?.shippingPerformance || {};
    const cust = reports?.customerMetrics || {};
    const series = reports?.dailySeries || [];
    const maxSeriesRev = Math.max(1, ...series.map((s: any) => Number(s.revenue || 0)));

    return (
      <div className="space-y-6 text-xs">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-[10px] text-slate-500">Quick Window</label>
              <select
                value={reportDays}
                onChange={(e) => {
                  setReportDays(e.target.value);
                  setReportFrom('');
                  setReportTo('');
                  loadReports({ days: e.target.value, from: '', to: '' });
                }}
                className="rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="7">Last 7 Days</option>
                <option value="30">Last 30 Days</option>
                <option value="90">Last 90 Days</option>
                <option value="365">Last 365 Days</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-500">From</label>
              <input type="date" value={reportFrom} onChange={(e) => setReportFrom(e.target.value)} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500">To</label>
              <input type="date" value={reportTo} onChange={(e) => setReportTo(e.target.value)} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
            </div>
            <button
              type="button"
              onClick={() => loadReports()}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-semibold hover:bg-slate-100"
            >
              Apply Filter
            </button>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await apiRequest('/admin/reports/export', { isAdmin: true });
              const blob = new Blob([res.csv], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `aurelia-orders-report.csv`;
              a.click();
              setMsg(`Exported ${res.count} orders to CSV`);
            }}
            className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white"
          >
            Export Orders CSV
          </button>
        </div>

        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-emerald-800 font-semibold">{msg}</div>}
        {reportsErr && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-rose-800">{reportsErr}</div>}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Gross Revenue (INR)', val: `INR ${Number(rev.grossRevenue || 0).toLocaleString()}`, sub: `Net after refunds: INR ${Number(rev.netRevenueAfterRefunds || 0).toLocaleString()}` },
            { label: 'Orders / AOV', val: `${ord.totalOrders || 0} orders`, sub: `AOV: INR ${Number(rev.averageOrderValue || 0).toLocaleString()}` },
            { label: 'Payment Success Rate', val: pay.successRatePct !== null && pay.successRatePct !== undefined ? `${pay.successRatePct}%` : 'No attempts', sub: `${pay.verifiedCount || 0} verified / ${pay.failedCount || 0} failed` },
            { label: 'Tax Collected', val: `INR ${Number(rev.taxCollected || 0).toLocaleString()}`, sub: `Shipping: INR ${Number(rev.shippingCollected || 0).toLocaleString()}` },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">{k.label}</p>
              <p className="text-lg font-bold text-slate-900 tabular-nums">{k.val}</p>
              <p className="text-[11px] text-slate-500">{k.sub}</p>
            </div>
          ))}
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Daily Revenue Chart ({reports?.range?.from} → {reports?.range?.to})</h3>
              <span className="text-[11px] text-slate-500">{series.length} active day(s)</span>
            </div>
            {series.length === 0 ? (
              <p className="text-slate-500 py-4">No paid orders in this date window.</p>
            ) : (
              <div className="space-y-2">
                {series.map((s: any) => (
                  <div key={s.date} className="flex items-center gap-3">
                    <span className="w-24 font-mono text-[11px] text-slate-600">{s.date}</span>
                    <div className="flex-1 h-4 rounded bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-amber-600 rounded"
                        style={{ width: `${Math.max(4, Math.round((Number(s.revenue || 0) / maxSeriesRev) * 100))}%` }}
                      />
                    </div>
                    <span className="w-28 text-right font-semibold tabular-nums">
                      {s.orders}x • {Number(s.revenue || 0).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
            <h3 className="font-bold text-sm">Customers, Refunds & Shipping Telemetry</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                <p className="font-semibold text-slate-700">Customer Acquisition</p>
                <p>Total Registered: <strong>{cust.totalCustomers ?? 0}</strong></p>
                <p>New in Period: <strong>{cust.newCustomersInPeriod ?? 0}</strong></p>
                <p>Active Buyers: <strong>{cust.activeBuyersInPeriod ?? 0}</strong></p>
                <p>Repeat Buyers (All-time): <strong>{cust.repeatBuyersAllTime ?? 0}</strong></p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                <p className="font-semibold text-slate-700">Refunds & Shipping</p>
                <p>Processed Refunds: <strong>{ref.processedCount ?? 0}</strong> (INR {Number(ref.processedTotal || 0).toLocaleString()})</p>
                <p>Shipments Total: <strong>{ship.totalShipments ?? 0}</strong></p>
                <p>Delivered / In-Transit: <strong>{ship.deliveredCount ?? 0}</strong> / <strong>{ship.inTransitCount ?? 0}</strong></p>
                <p>Exceptions / RTO: <strong>{ship.exceptionOrRtoCount ?? 0}</strong></p>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              All values above are aggregated directly from database orders, payments, refunds, and shipments. Storefront session conversion rate is omitted until analytics session tracking is connected.
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 overflow-x-auto">
            <h3 className="font-bold text-sm">Product Performance (Best Sellers in Period)</h3>
            {(reports?.productPerformance || []).length === 0 ? (
              <p className="text-slate-500">No product sales recorded in this period.</p>
            ) : (
              <table className="w-full text-left">
                <thead className="text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2">SKU</th>
                    <th className="py-2">Product</th>
                    <th className="py-2 text-right">Units</th>
                    <th className="py-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(reports?.productPerformance || []).slice(0, 15).map((p: any) => (
                    <tr key={p.sku}>
                      <td className="py-2 font-mono">{p.sku}</td>
                      <td className="py-2 font-medium">{p.productName}</td>
                      <td className="py-2 text-right">{p.unitsSold}</td>
                      <td className="py-2 text-right font-semibold tabular-nums">{Number(p.revenue).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 overflow-x-auto">
            <h3 className="font-bold text-sm">Country-wise Sales & Tax Breakdown</h3>
            {(reports?.countrySales || []).length === 0 ? (
              <p className="text-slate-500">No country sales in this period.</p>
            ) : (
              <table className="w-full text-left">
                <thead className="text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2">Country</th>
                    <th className="py-2 text-right">Orders</th>
                    <th className="py-2 text-right">Revenue</th>
                    <th className="py-2 text-right">Tax Collected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(reports?.countrySales || []).map((c: any) => (
                    <tr key={c.countryCode}>
                      <td className="py-2 font-semibold">{c.countryCode}</td>
                      <td className="py-2 text-right">{c.orders}</td>
                      <td className="py-2 text-right font-semibold tabular-nums">{Number(c.revenue).toLocaleString()}</td>
                      <td className="py-2 text-right tabular-nums">{Number(c.taxAmount).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'audit') {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        {audits.map((a) => (
          <div key={a.id} className="p-3.5 text-xs flex justify-between">
            <span><strong>{a.action}</strong> on {a.resource} ({a.actorEmail || 'system'})</span>
            <span className="text-slate-400">{new Date(a.createdAt).toLocaleString()}</span>
          </div>
        ))}
      </div>
    );
  }

  if (mode === 'backups') {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={async () => {
            const b = await apiRequest('/admin/backups', { method: 'POST', isAdmin: true });
            setMsg(`Encrypted AES-256-GCM snapshot created: ${b.backupNumber}`);
            load();
          }}
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white"
        >
          + Create Encrypted Full Backup Now
        </button>
        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
          {backups.map((b) => (
            <div key={b.id} className="p-4 text-xs flex flex-wrap justify-between items-center gap-3">
              <div>
                <p className="font-mono font-bold">{b.backupNumber} ({b.type})</p>
                <p className="text-slate-500">AES-256-GCM Encrypted • SHA256: {b.checksum.slice(0, 16)}...</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-emerald-700">{(b.sizeBytes / 1024).toFixed(1)} KB</span>
                <button
                  type="button"
                  onClick={async () => {
                    const v = await apiRequest(`/admin/backups/${b.id}/verify`, { isAdmin: true });
                    setMsg(
                      v.valid
                        ? `Verified SHA-256 & AES-256-GCM decrypt for ${b.backupNumber} (${v.counts?.products || 0} products, ${v.counts?.orders || 0} orders, ${v.counts?.settings || 0} settings)`
                        : `Verification failed: ${v.reason}`,
                    );
                  }}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50"
                >
                  Verify Decrypt
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await apiRequest(`/admin/backups/${b.id}/restore`, {
                      method: 'POST',
                      isAdmin: true,
                      body: JSON.stringify({ mode: 'DRY_RUN' }),
                    });
                    setMsg(`Dry-run restore OK for ${r.backupNumber}: archive readable (${r.counts?.orders || 0} orders, ${r.counts?.settings || 0} settings)`);
                  }}
                  className="rounded-lg border border-amber-300 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-50"
                >
                  Dry-Run Restore
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await apiRequest(`/admin/backups/${b.id}/restore`, {
                      method: 'POST',
                      isAdmin: true,
                      body: JSON.stringify({ mode: 'RESTORE_CONFIG' }),
                    });
                    setMsg(`Restored ${r.restoredSettingsCount} website settings from encrypted snapshot ${r.backupNumber}`);
                  }}
                  className="rounded-lg bg-slate-900 px-2.5 py-1 font-semibold text-white hover:bg-amber-700"
                >
                  Restore Config
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      {health && (
        <>
          <div className="grid sm:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs">
              <p className="text-slate-400">API Status</p>
              <p className="text-lg font-bold text-emerald-700">{health.status}</p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs">
              <p className="text-slate-400">PostgreSQL Latency</p>
              <p className="text-lg font-bold">{health.database?.latencyMs} ms</p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs">
              <p className="text-slate-400">Cache Engine</p>
              <p className="text-lg font-bold uppercase">{health.cache?.mode}</p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs">
              <p className="text-slate-400">Memory RSS</p>
              <p className="text-lg font-bold">{health.memoryUsageMb} MB</p>
            </div>
          </div>

          {mode === 'health' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <h2 className="font-bold text-sm">Enterprise Background Jobs & Queue Engine</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Engine:{' '}
                      <strong className={jobsData?.redisAvailable ? 'text-emerald-700' : 'text-amber-700'}>
                        {jobsData?.queueEngine || 'checking...'}
                      </strong>
                      {jobsData?.reason ? ` — ${jobsData.reason}` : ''}
                    </p>
                  </div>
                  <span className="text-slate-500">
                    Uptime: {health.uptimeSeconds}s • Dead-letter: {jobsData?.deadLetterCount ?? 0}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(jobsData?.catalog || [
                    { name: 'scheduled-promotions' },
                    { name: 'abandoned-cart-reminders' },
                    { name: 'notification-delivery' },
                    { name: 'refund-reconciliation' },
                    { name: 'payment-webhook-processing' },
                    { name: 'courier-webhook-processing' },
                    { name: 'order-status-synchronization' },
                    { name: 'inventory-reconciliation' },
                    { name: 'scheduled-price-changes' },
                    { name: 'report-generation' },
                  ]).map((job: any) => (
                    <button
                      key={job.name}
                      type="button"
                      title={job.description || job.name}
                      onClick={async () => {
                        const res = await apiRequest(`/admin/jobs/${job.name}/run`, { method: 'POST', isAdmin: true });
                        setMsg(`${res.name}: ${res.lastResult}`);
                        load();
                      }}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                    >
                      Run {job.name}
                    </button>
                  ))}
                </div>
                {(jobsData?.scheduledJobs || health.scheduledJobs || []).map((j: any) => (
                  <div key={j.id} className="py-1.5 border-b border-slate-100 flex flex-wrap justify-between gap-2">
                    <span className="font-mono font-semibold">{j.name} <span className="text-slate-400">({j.cron})</span></span>
                    <span className="text-slate-700">{j.lastResult || j.status}</span>
                  </div>
                ))}

                {(jobsData?.executions || []).length > 0 && (
                  <div className="pt-3 border-t border-slate-200 space-y-1.5">
                    <h3 className="font-bold text-slate-900">Recent Job Executions & Dead-Letter Queue ({jobsData.executions.length})</h3>
                    {(jobsData.executions || []).slice(0, 15).map((ex: any) => (
                      <div key={ex.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 border border-slate-200">
                        <div className="min-w-0">
                          <span className="font-mono font-semibold">{ex.jobName}</span>
                          <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            ex.status === 'COMPLETED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ex.status === 'DEAD_LETTER'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}>
                            {ex.status} ({ex.attempts}/{ex.maxAttempts})
                          </span>
                          <span className="ml-2 text-[10px] text-slate-500 font-mono">key: {ex.idempotencyKey}</span>
                          {ex.error && <p className="text-rose-700 text-[11px] mt-0.5">{ex.error}</p>}
                          {ex.result?.summary && <p className="text-slate-600 text-[11px] mt-0.5">{ex.result.summary}</p>}
                        </div>
                        {(ex.status === 'FAILED' || ex.status === 'DEAD_LETTER') && (
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await apiRequest(`/admin/jobs/executions/${ex.id}/retry`, {
                                method: 'POST',
                                isAdmin: true,
                              });
                              setMsg(`Retried ${ex.jobName}: ${r.lastResult || r.execution?.status}`);
                              load();
                            }}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold hover:bg-slate-100"
                          >
                            Retry Job
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2 text-xs">
                <h2 className="font-bold text-sm">Error & System Monitoring Logs ({health.errorLogs?.length || 0})</h2>
                {(health.errorLogs || []).length === 0 ? (
                  <p className="text-emerald-700 font-medium">No unhandled 500/system errors recorded.</p>
                ) : (
                  (health.errorLogs || []).map((log: any) => (
                    <div key={log.id} className="py-2 border-b border-slate-100 flex justify-between gap-4">
                      <div>
                        <span className={`inline-block rounded px-1.5 py-0.5 font-mono text-[10px] mr-2 ${log.level === 'ERROR' ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-700'}`}>
                          {log.level}
                        </span>
                        <strong className="text-slate-800">{log.module}:</strong>{' '}
                        <span className="text-slate-700">{log.message}</span>
                      </div>
                      <span className="text-slate-400 shrink-0">{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}

      {mode === 'security' && (
        <>
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 text-xs">
            <h2 className="font-bold text-sm">Super Admin Multi-Factor Authentication (TOTP)</h2>
            <button
              type="button"
              onClick={async () => {
                const res = await apiRequest('/admin/auth/mfa/setup', { method: 'POST', isAdmin: true });
                setMfaSetup(res);
              }}
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
            >
              Generate MFA Authenticator Secret
            </button>
            {mfaSetup && (
              <div className="space-y-2 bg-slate-50 p-4 rounded-xl">
                <p className="font-mono break-all">OTPAuth URI: {mfaSetup.otpauthUrl}</p>
                <div className="flex gap-2">
                  <input placeholder="Enter 6-digit TOTP code" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-1.5" />
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/admin/auth/mfa/enable', {
                        method: 'POST',
                        isAdmin: true,
                        body: JSON.stringify({ totpCode }),
                      });
                      setMsg('MFA Enabled for Super Admin account');
                    }}
                    className="rounded-lg bg-emerald-700 px-4 py-1.5 font-semibold text-white"
                  >
                    Verify & Enable MFA
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2 text-xs">
            <h2 className="font-bold text-sm">Active Admin Sessions ({health?.activeAdminSessions?.length || 0})</h2>
            {(health?.activeAdminSessions || []).map((s: any) => (
              <div key={s.id} className="flex justify-between items-center py-2 border-b border-slate-100">
                <span>{s.adminUser?.email} • IP: {s.ipAddress || 'local'}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/admin/security/sessions/${s.id}`, { method: 'DELETE', isAdmin: true });
                    setMsg('Admin session revoked');
                    load();
                  }}
                  className="text-rose-600 font-semibold"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
