'use client';

import React, { useEffect, useState } from 'react';
import { formatMoney } from '@gcp/shared';
import { apiRequest } from '@/lib/api';

export function ProductsAdminModule() {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [attrGroups, setAttrGroups] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<'ALL' | 'ACTIVE' | 'DRAFT' | 'OUT_OF_STOCK'>('ALL');
  const [showAttributes, setShowAttributes] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [form, setForm] = useState({
    sku: '',
    name: '',
    productType: 'SIMPLE',
    shortDescription: '',
    description: '',
    basePrice: '4999',
    mrp: '6499',
    stockOnHand: '30',
    categoryId: '',
    brandId: '',
    imageUrl: '/images/products/placeholder.svg',
    seoTitle: '',
    seoDescription: '',
  });

  const load = () => {
    Promise.all([
      apiRequest(`/admin/products?search=${encodeURIComponent(search)}`, { isAdmin: true }),
      apiRequest('/admin/categories', { isAdmin: true }),
      apiRequest('/admin/brands', { isAdmin: true }),
      apiRequest('/admin/attributes', { isAdmin: true }).catch(() => []),
    ])
      .then(([p, c, b, a]) => {
        setProducts(p || []);
        setCategories(c || []);
        setBrands(b || []);
        setAttrGroups(a || []);
        if (editing) {
          const refreshed = (p || []).find((x: any) => x.id === editing.id);
          if (refreshed) setEditing(refreshed);
        }
      })
      .catch(() => undefined);
  };

  useEffect(load, [search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    try {
      await apiRequest('/admin/products', {
        method: 'POST',
        isAdmin: true,
        body: JSON.stringify({
          ...form,
          basePrice: Number(form.basePrice),
          mrp: Number(form.mrp),
          stockOnHand: Number(form.stockOnHand),
        }),
      });
      setShowCreate(false);
      setMsg('Product created and synced to storefront');
      load();
    } catch (err: any) {
      setErrMsg(err?.message || 'Failed to create product.');
    }
  };

  const [varForm, setVarForm] = useState({ sku: '', title: '', price: '', mrp: '', color: '', size: '', material: '', capacity: '' });
  const [imgForm, setImgForm] = useState({ url: '', altText: '', isPrimary: true });
  const [uploadingCreateImg, setUploadingCreateImg] = useState(false);
  const [uploadingEditImg, setUploadingEditImg] = useState(false);
  const [addingImgUrl, setAddingImgUrl] = useState(false);
  const [vidForm, setVidForm] = useState({ url: '', title: '', thumbnailUrl: '' });

  const handleUploadCreateImage = async (file: File) => {
    setErrMsg('');
    setUploadingCreateImg(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (form.name.trim()) fd.append('altText', form.name.trim());
      fd.append('folder', 'products');
      const asset = await apiRequest('/admin/media/upload', {
        method: 'POST',
        isAdmin: true,
        body: fd,
      });
      setForm((prev) => ({ ...prev, imageUrl: asset.url }));
      setMsg('Product image uploaded');
    } catch (err: any) {
      setErrMsg(err?.message || 'Failed to upload image.');
    } finally {
      setUploadingCreateImg(false);
    }
  };

  const handleUploadProductImage = async (file: File) => {
    if (!editing) return;
    setErrMsg('');
    setUploadingEditImg(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('altText', imgForm.altText.trim() || editing.name);
      fd.append('isPrimary', String(Boolean(imgForm.isPrimary)));
      await apiRequest(`/admin/products/${editing.id}/images/upload`, {
        method: 'POST',
        isAdmin: true,
        body: fd,
      });
      setImgForm({ url: '', altText: '', isPrimary: false });
      setMsg('Product image uploaded and added');
      load();
    } catch (err: any) {
      setErrMsg(err?.message || 'Failed to upload product image.');
    } finally {
      setUploadingEditImg(false);
    }
  };
  const [bundleCompId, setBundleCompId] = useState('');
  const [bundleQty, setBundleQty] = useState('1');
  const [bundleDisc, setBundleDisc] = useState('10');
  const [bundleAutoPrice, setBundleAutoPrice] = useState(true);
  const [specKey, setSpecKey] = useState('');
  const [specVal, setSpecVal] = useState('');
  const [newAttr, setNewAttr] = useState({ code: '', name: '', categorySlug: '', inputType: 'SELECT', valuesCsv: '' });
  const [availCountry, setAvailCountry] = useState('US');

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await apiRequest(`/admin/products/${editing.id}`, {
      method: 'PUT',
      isAdmin: true,
      body: JSON.stringify({
        name: editing.name,
        productType: editing.productType || 'SIMPLE',
        shortDescription: editing.shortDescription,
        description: editing.description,
        basePrice: Number(editing.basePrice),
        mrp: Number(editing.mrp),
        status: editing.status,
        warrantyText: editing.warrantyText,
        returnWindowDays: Number(editing.returnWindowDays ?? 14),
        isReturnable: Boolean(editing.isReturnable ?? true),
        taxClass: editing.taxClass || 'STANDARD',
        weightGrams: Number(editing.weightGrams ?? 500),
        canonicalUrl: editing.canonicalUrl,
        includeInSitemap: Boolean(editing.includeInSitemap ?? true),
        isFeatured: Boolean(editing.isFeatured),
        isBestSeller: Boolean(editing.isBestSeller),
        isNewArrival: Boolean(editing.isNewArrival),
        isTrending: Boolean(editing.isTrending),
        badgeText: editing.badgeText,
        seoTitle: editing.seoTitle,
        seoDescription: editing.seoDescription,
      }),
    });
    setEditing(null);
    setMsg('Product configuration updated in PostgreSQL');
    load();
  };

  const filteredProducts = products.filter((p) => {
    const stock = (p.inventoryItems || []).reduce((s: number, i: any) => s + (i.onHand - i.reserved), 0);
    if (statusTab === 'ACTIVE') return p.status === 'ACTIVE' && stock > 0;
    if (statusTab === 'DRAFT') return p.status !== 'ACTIVE';
    if (statusTab === 'OUT_OF_STOCK') return stock <= 0;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 p-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['ALL', `All (${products.length})`],
              ['ACTIVE', 'Live'],
              ['DRAFT', 'Draft / Archived'],
              ['OUT_OF_STOCK', 'Out of Stock'],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setStatusTab(tabKey)}
              className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                statusTab === tabKey
                  ? 'bg-[#1e1b4b] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products or SKU..."
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs w-full sm:w-56 focus:border-[#9f2089] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowCreate(!showCreate)}
            className="rounded-lg bg-[#9f2089] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            {showCreate ? 'Close Form' : '+ Add Product'}
          </button>
        </div>
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">{msg}</div>}
      {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">{errMsg}</div>}

      {showCreate && (
        <form onSubmit={handleCreate} className="rounded-2xl bg-white border border-slate-200 p-5 grid sm:grid-cols-2 gap-3 text-xs">
          <input required placeholder="SKU (e.g. AUR-NEW-010)" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input required placeholder="Product Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <select value={form.productType} onChange={(e) => setForm({ ...form, productType: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
            <option value="SIMPLE">SIMPLE PRODUCT</option>
            <option value="CONFIGURABLE">CONFIGURABLE (VARIANTS)</option>
            <option value="BUNDLE">PRODUCT BUNDLE / COMBO</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input required type="number" placeholder="Price (INR)" value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
            <input required type="number" placeholder="MRP (INR)" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Brand</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <input placeholder="Initial Stock On Hand" type="number" value={form.stockOnHand} onChange={(e) => setForm({ ...form, stockOnHand: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">Product Main Photo (Upload PNG/JPG/WebP or paste URL)</span>
              <label className="cursor-pointer rounded-lg bg-[#9f2089] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">
                <span>{uploadingCreateImg ? 'Uploading...' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  disabled={uploadingCreateImg}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadCreateImage(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
            <div className="flex items-center gap-3">
              <img
                src={form.imageUrl || '/images/products/placeholder.svg'}
                alt="Preview"
                className="h-14 w-14 rounded-lg border border-slate-200 bg-white object-cover shrink-0"
              />
              <input
                placeholder="Or paste Image URL (https://... or /images/...)"
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
              />
            </div>
          </div>
          <input placeholder="Short Description" value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2" />
          <textarea required rows={3} placeholder="Full Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2" />
          <button className="sm:col-span-2 rounded-xl bg-[#9f2089] py-2.5 font-semibold text-white hover:opacity-90">Create Product</button>
        </form>
      )}

      {editing && (
        <div className="rounded-2xl bg-amber-50/50 border border-amber-300 p-5 space-y-5 text-xs">
          <form onSubmit={handleSaveEdit} className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3 flex justify-between items-center">
              <h3 className="font-bold text-slate-900 text-sm">Edit Product Configuration: {editing.sku}</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-500 hover:underline">Close</button>
            </div>
            <input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Product Name" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2">
              <option value="ACTIVE">ACTIVE</option>
              <option value="DRAFT">DRAFT</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
            <input value={editing.badgeText || ''} onChange={(e) => setEditing({ ...editing, badgeText: e.target.value })} placeholder="Badge (e.g. Best Seller)" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <input required type="number" value={editing.basePrice} onChange={(e) => setEditing({ ...editing, basePrice: e.target.value })} placeholder="Price (INR)" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <input required type="number" value={editing.mrp} onChange={(e) => setEditing({ ...editing, mrp: e.target.value })} placeholder="MRP (INR)" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <input type="number" value={editing.weightGrams ?? 500} onChange={(e) => setEditing({ ...editing, weightGrams: e.target.value })} placeholder="Weight (grams)" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <input value={editing.warrantyText || ''} onChange={(e) => setEditing({ ...editing, warrantyText: e.target.value })} placeholder="Warranty Text" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <input type="number" value={editing.returnWindowDays ?? 14} onChange={(e) => setEditing({ ...editing, returnWindowDays: e.target.value })} placeholder="Return Window (days)" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <input value={editing.taxClass || 'STANDARD'} onChange={(e) => setEditing({ ...editing, taxClass: e.target.value })} placeholder="Tax Class" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <input value={editing.seoTitle || ''} onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })} placeholder="SEO Title" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <input value={editing.seoDescription || ''} onChange={(e) => setEditing({ ...editing, seoDescription: e.target.value })} placeholder="SEO Meta Description" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <input value={editing.canonicalUrl || ''} onChange={(e) => setEditing({ ...editing, canonicalUrl: e.target.value })} placeholder="Canonical URL" className="rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <div className="sm:col-span-3 flex flex-wrap gap-4 py-1">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.isFeatured)} onChange={(e) => setEditing({ ...editing, isFeatured: e.target.checked })} /> Featured</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.isBestSeller)} onChange={(e) => setEditing({ ...editing, isBestSeller: e.target.checked })} /> Best Seller</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.isNewArrival)} onChange={(e) => setEditing({ ...editing, isNewArrival: e.target.checked })} /> New Arrival</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.isTrending)} onChange={(e) => setEditing({ ...editing, isTrending: e.target.checked })} /> Trending</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={editing.isReturnable !== false} onChange={(e) => setEditing({ ...editing, isReturnable: e.target.checked })} /> Returnable</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={editing.includeInSitemap !== false} onChange={(e) => setEditing({ ...editing, includeInSitemap: e.target.checked })} /> Include in Sitemap</label>
            </div>
            <button className="sm:col-span-3 rounded-xl bg-slate-900 py-2.5 font-semibold text-white">Save Product Configuration</button>
          </form>

          {/* Variants & Images & Videos & Country Availability */}
          <div className="grid md:grid-cols-2 gap-4 border-t border-amber-200 pt-4">
            <div className="space-y-2">
              <p className="font-bold">Variants & Structured Attributes ({editing.variants?.length || 0})</p>
              {(editing.variants || []).map((v: any) => (
                <div key={v.id} className="flex justify-between items-center bg-white rounded px-2 py-1.5 border border-slate-200">
                  <div>
                    <span className="font-semibold">{v.title} ({v.sku}) — {formatMoney(v.price, 'INR')}</span>
                    {v.attributes && Object.keys(v.attributes).length > 0 && (
                      <p className="text-[10px] text-slate-500">
                        {Object.entries(v.attributes).filter(([, val]) => Boolean(val)).map(([k, val]) => `${k}: ${val}`).join(' • ')}
                      </p>
                    )}
                  </div>
                  <button type="button" onClick={async () => { await apiRequest(`/admin/products/variants/${v.id}`, { method: 'DELETE', isAdmin: true }); setMsg('Variant removed'); load(); }} className="text-rose-600 font-bold">×</button>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-1.5">
                <input placeholder="Var SKU" value={varForm.sku} onChange={(e) => setVarForm({ ...varForm, sku: e.target.value })} className="rounded border bg-white px-2 py-1" />
                <input placeholder="Title" value={varForm.title} onChange={(e) => setVarForm({ ...varForm, title: e.target.value })} className="rounded border bg-white px-2 py-1" />
                <input type="number" placeholder="Price" value={varForm.price} onChange={(e) => setVarForm({ ...varForm, price: e.target.value })} className="rounded border bg-white px-2 py-1" />
                <input placeholder="Color (e.g. Obsidian)" value={varForm.color} onChange={(e) => setVarForm({ ...varForm, color: e.target.value })} className="rounded border bg-white px-2 py-1" />
                <input placeholder="Size" value={varForm.size} onChange={(e) => setVarForm({ ...varForm, size: e.target.value })} className="rounded border bg-white px-2 py-1" />
                <input placeholder="Material" value={varForm.material} onChange={(e) => setVarForm({ ...varForm, material: e.target.value })} className="rounded border bg-white px-2 py-1" />
                <input placeholder="Capacity" value={varForm.capacity} onChange={(e) => setVarForm({ ...varForm, capacity: e.target.value })} className="rounded border bg-white px-2 py-1" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!varForm.sku || !varForm.title) return;
                    const attrs: Record<string, string> = {};
                    if (varForm.color.trim()) attrs.color = varForm.color.trim();
                    if (varForm.size.trim()) attrs.size = varForm.size.trim();
                    if (varForm.material.trim()) attrs.material = varForm.material.trim();
                    if (varForm.capacity.trim()) attrs.capacity = varForm.capacity.trim();
                    await apiRequest(`/admin/products/${editing.id}/variants`, {
                      method: 'POST',
                      isAdmin: true,
                      body: JSON.stringify({
                        sku: varForm.sku,
                        title: varForm.title,
                        price: Number(varForm.price || editing.basePrice),
                        mrp: Number(varForm.mrp || editing.mrp),
                        attributes: attrs,
                      }),
                    });
                    setVarForm({ sku: '', title: '', price: '', mrp: '', color: '', size: '', material: '', capacity: '' });
                    setMsg('Variant with attributes added');
                    load();
                  }}
                  className="rounded bg-slate-900 text-white font-semibold py-1"
                >
                  + Add Variant
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">Product Images ({editing.images?.length || 0})</p>
                  <label className="cursor-pointer rounded-lg bg-[#9f2089] px-3 py-1 text-[11px] font-semibold text-white hover:opacity-90">
                    <span>{uploadingEditImg ? 'Uploading...' : '+ Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={uploadingEditImg}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadProductImage(f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
                {(editing.images || []).map((img: any) => (
                  <div key={img.id} className="flex items-center justify-between gap-2 bg-white rounded-lg p-1.5 border border-slate-200">
                    <div className="flex items-center gap-2 min-w-0">
                      <img src={img.url} alt={img.altText || editing.name} className="h-10 w-10 rounded object-cover border border-slate-100 shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800">{img.altText || img.url}</p>
                        {img.isPrimary ? (
                          <span className="inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Main Photo
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              setErrMsg('');
                              try {
                                await apiRequest(`/admin/products/images/${img.id}/primary`, { method: 'PATCH', isAdmin: true });
                                setMsg('Main product photo updated');
                                load();
                              } catch (err: any) {
                                setErrMsg(err?.message || 'Failed to update main photo.');
                              }
                            }}
                            className="text-[10px] font-semibold text-[#9f2089] hover:underline"
                          >
                            Set as Main
                          </button>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setErrMsg('');
                        try {
                          await apiRequest(`/admin/products/images/${img.id}`, { method: 'DELETE', isAdmin: true });
                          setMsg('Image removed');
                          load();
                        } catch (err: any) {
                          setErrMsg(err?.message || 'Failed to delete image.');
                        }
                      }}
                      className="px-1.5 text-rose-600 font-bold"
                      title="Delete image"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2">
                  <div className="flex flex-wrap sm:flex-nowrap gap-1.5">
                    <input
                      placeholder="Or paste Image URL (https://... or /images/...)"
                      value={imgForm.url}
                      onChange={(e) => setImgForm({ ...imgForm, url: e.target.value })}
                      className="flex-1 min-w-0 rounded border border-slate-300 bg-white px-2 py-1"
                    />
                    <input
                      placeholder="Alt Text (optional)"
                      value={imgForm.altText}
                      onChange={(e) => setImgForm({ ...imgForm, altText: e.target.value })}
                      className="w-full sm:w-32 rounded border border-slate-300 bg-white px-2 py-1"
                    />
                    <button
                      type="button"
                      disabled={addingImgUrl || !imgForm.url.trim()}
                      onClick={async () => {
                        if (!imgForm.url.trim()) return;
                        setErrMsg('');
                        setAddingImgUrl(true);
                        try {
                          await apiRequest(`/admin/products/${editing.id}/images`, {
                            method: 'POST',
                            isAdmin: true,
                            body: JSON.stringify({
                              url: imgForm.url.trim(),
                              altText: imgForm.altText.trim() || editing.name,
                              isPrimary: Boolean(imgForm.isPrimary),
                            }),
                          });
                          setImgForm({ url: '', altText: '', isPrimary: false });
                          setMsg('Image added to product');
                          load();
                        } catch (err: any) {
                          setErrMsg(err?.message || 'Failed to add image URL.');
                        } finally {
                          setAddingImgUrl(false);
                        }
                      }}
                      className="rounded bg-slate-900 text-white px-3 py-1 font-semibold disabled:opacity-40"
                    >
                      {addingImgUrl ? 'Saving...' : '+ Add URL'}
                    </button>
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                    <input
                      type="checkbox"
                      checked={Boolean(imgForm.isPrimary)}
                      onChange={(e) => setImgForm({ ...imgForm, isPrimary: e.target.checked })}
                    />
                    <span>Set uploaded / added photo as Main Product Image</span>
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-bold">Product Videos ({editing.videos?.length || 0})</p>
                {(editing.videos || []).map((vid: any) => (
                  <div key={vid.id} className="flex justify-between bg-white rounded px-2 py-1 border border-slate-200">
                    <span className="truncate">{vid.title || vid.url}</span>
                    <button type="button" onClick={async () => { await apiRequest(`/admin/products/videos/${vid.id}`, { method: 'DELETE', isAdmin: true }); setMsg('Video removed'); load(); }} className="text-rose-600">×</button>
                  </div>
                ))}
                <div className="grid grid-cols-3 gap-1">
                  <input placeholder="Video URL / Media Path" value={vidForm.url} onChange={(e) => setVidForm({ ...vidForm, url: e.target.value })} className="col-span-2 rounded border bg-white px-2 py-1" />
                  <input placeholder="Video Title" value={vidForm.title} onChange={(e) => setVidForm({ ...vidForm, title: e.target.value })} className="rounded border bg-white px-2 py-1" />
                  <input placeholder="Thumbnail URL (opt)" value={vidForm.thumbnailUrl} onChange={(e) => setVidForm({ ...vidForm, thumbnailUrl: e.target.value })} className="col-span-2 rounded border bg-white px-2 py-1" />
                  <button type="button" onClick={async () => { if (!vidForm.url) return; try { await apiRequest(`/admin/products/${editing.id}/videos`, { method: 'POST', isAdmin: true, body: JSON.stringify(vidForm) }); setVidForm({ url: '', title: '', thumbnailUrl: '' }); setMsg('Video added'); load(); } catch (err: any) { setErrMsg(err?.message || 'Failed to add video'); } }} className="rounded bg-slate-900 text-white px-2 font-semibold">+ Video</button>
                </div>
              </div>

              <div className="space-y-1">
                <p className="font-bold">Country Availability</p>
                <div className="flex gap-1">
                  <input maxLength={2} value={availCountry} onChange={(e) => setAvailCountry(e.target.value.toUpperCase())} className="w-16 rounded border bg-white px-2 py-1 uppercase" />
                  <button type="button" onClick={async () => { await apiRequest(`/admin/products/${editing.id}/country-availability`, { method: 'PUT', isAdmin: true, body: JSON.stringify({ countryCode: availCountry, isAvailable: true }) }); setMsg(`Enabled in ${availCountry}`); }} className="rounded bg-emerald-700 text-white px-2 py-1 font-semibold">Allow</button>
                  <button type="button" onClick={async () => { await apiRequest(`/admin/products/${editing.id}/country-availability`, { method: 'PUT', isAdmin: true, body: JSON.stringify({ countryCode: availCountry, isAvailable: false }) }); setMsg(`Restricted in ${availCountry}`); }} className="rounded bg-rose-700 text-white px-2 py-1 font-semibold">Block</button>
                </div>
              </div>
            </div>
          </div>

          {/* Technical Specifications & Structured Attribute Assignments */}
          <div className="grid md:grid-cols-2 gap-4 border-t border-amber-200 pt-4">
            <div className="space-y-2">
              <p className="font-bold">Technical Specifications ({Object.keys(editing.specifications || {}).length})</p>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {Object.entries(editing.specifications || {}).map(([k, v]) => (
                  <div key={k} className="flex justify-between items-center bg-white rounded px-2 py-1 border border-slate-200">
                    <span><strong>{k}:</strong> {String(v)}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextSpecs = { ...(editing.specifications || {}) };
                        delete nextSpecs[k];
                        await apiRequest(`/admin/products/${editing.id}/attributes`, { method: 'PUT', isAdmin: true, body: JSON.stringify({ specifications: nextSpecs }) });
                        setMsg('Specification removed');
                        load();
                      }}
                      className="text-rose-600"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-1">
                <input placeholder="Spec Name (e.g. Battery)" value={specKey} onChange={(e) => setSpecKey(e.target.value)} className="w-1/2 rounded border bg-white px-2 py-1" />
                <input placeholder="Value (e.g. 40 Hours)" value={specVal} onChange={(e) => setSpecVal(e.target.value)} className="w-1/3 rounded border bg-white px-2 py-1" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!specKey.trim() || !specVal.trim()) return;
                    const nextSpecs = { ...(editing.specifications || {}), [specKey.trim()]: specVal.trim() };
                    await apiRequest(`/admin/products/${editing.id}/attributes`, { method: 'PUT', isAdmin: true, body: JSON.stringify({ specifications: nextSpecs }) });
                    setSpecKey('');
                    setSpecVal('');
                    setMsg('Technical specification saved');
                    load();
                  }}
                  className="rounded bg-slate-900 text-white px-2 font-semibold"
                >
                  + Spec
                </button>
              </div>
            </div>

            {/* Bundle / Combo Components Editor */}
            <div className="space-y-2">
              <p className="font-bold">Bundle / Combo Components ({editing.bundleParents?.length || 0})</p>
              {(editing.bundleParents || []).map((bp: any) => (
                <div key={bp.id} className="flex justify-between items-center bg-white rounded px-2 py-1 border border-slate-200">
                  <span>{bp.component?.name || bp.componentId} × {bp.quantity} ({bp.discountPercent}% disc.)</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/admin/products/bundles/${bp.id}`, { method: 'DELETE', isAdmin: true });
                      setMsg('Component removed from bundle');
                      load();
                    }}
                    className="text-rose-600 font-bold"
                  >
                    ×
                  </button>
                </div>
              ))}
              <div className="grid grid-cols-4 gap-1">
                <select value={bundleCompId} onChange={(e) => setBundleCompId(e.target.value)} className="col-span-2 rounded border bg-white px-2 py-1">
                  <option value="">Add component product...</option>
                  {products.filter((p) => p.id !== editing.id && p.productType !== 'BUNDLE').map((p) => (
                    <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                  ))}
                </select>
                <input type="number" min={1} placeholder="Qty" value={bundleQty} onChange={(e) => setBundleQty(e.target.value)} className="rounded border bg-white px-2 py-1" />
                <input type="number" min={0} max={90} placeholder="Disc %" value={bundleDisc} onChange={(e) => setBundleDisc(e.target.value)} className="rounded border bg-white px-2 py-1" />
              </div>
              <div className="flex justify-between items-center pt-1">
                <label className="flex items-center gap-1.5 text-[11px]">
                  <input type="checkbox" checked={bundleAutoPrice} onChange={(e) => setBundleAutoPrice(e.target.checked)} />
                  Auto-calculate bundle price from components
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    if (!bundleCompId) return;
                    setErrMsg('');
                    const existingItems = (editing.bundleParents || []).map((bp: any) => ({
                      componentId: bp.componentId,
                      componentVariantId: bp.componentVariantId || null,
                      quantity: bp.quantity,
                      discountPercent: Number(bp.discountPercent || 0),
                    }));
                    existingItems.push({
                      componentId: bundleCompId,
                      quantity: Number(bundleQty || 1),
                      discountPercent: Number(bundleDisc || 0),
                    });
                    try {
                      await apiRequest(`/admin/products/${editing.id}/bundles`, {
                        method: 'POST',
                        isAdmin: true,
                        body: JSON.stringify({ items: existingItems, autoCalculatePrice: bundleAutoPrice }),
                      });
                      setBundleCompId('');
                      setMsg('Bundle components updated & inventory linked');
                      load();
                    } catch (err: any) {
                      setErrMsg(err?.message || 'Failed to update bundle');
                    }
                  }}
                  className="rounded bg-amber-600 px-3 py-1 font-semibold text-white"
                >
                  Save Bundle
                </button>
              </div>
            </div>
          </div>

          {/* Assigned Category Attribute Values */}
          {attrGroups.length > 0 && (
            <div className="border-t border-amber-200 pt-3 space-y-2">
              <p className="font-bold">Structured Attribute Assignments</p>
              <div className="flex flex-wrap gap-2">
                {attrGroups.flatMap((ag: any) =>
                  (ag.values || []).map((val: any) => {
                    const assignedIds = new Set((editing.attributeValues || []).map((av: any) => av.attributeValueId));
                    const active = assignedIds.has(val.id);
                    return (
                      <button
                        key={val.id}
                        type="button"
                        onClick={async () => {
                          const nextIds = active
                            ? Array.from(assignedIds).filter((id) => id !== val.id)
                            : [...Array.from(assignedIds), val.id];
                          await apiRequest(`/admin/products/${editing.id}/attributes`, {
                            method: 'PUT',
                            isAdmin: true,
                            body: JSON.stringify({ attributeValueIds: nextIds }),
                          });
                          load();
                        }}
                        className={`rounded-full px-2.5 py-1 border text-[11px] font-semibold ${
                          active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {ag.name}: {val.label}
                      </button>
                    );
                  }),
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Products Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
            <tr>
              <th className="p-3">SKU</th>
              <th className="p-3">Product</th>
              <th className="p-3">Price</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-500">
                  No products in this tab yet. Click <strong>+ Add Product</strong> above to upload your first item.
                </td>
              </tr>
            ) : (
            filteredProducts.map((p) => {
              const stock = (p.inventoryItems || []).reduce((s: number, i: any) => s + (i.onHand - i.reserved), 0);
              return (
                <tr key={p.id}>
                  <td className="p-3 font-mono">{p.sku}</td>
                  <td className="p-3 font-semibold text-slate-900">{p.name}</td>
                  <td className="p-3 tabular-nums">{formatMoney(p.basePrice, 'INR')}</td>
                  <td className="p-3 tabular-nums">{stock}</td>
                  <td className="p-3"><span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 font-semibold">{p.status}</span></td>
                  <td className="p-3 flex gap-3">
                    <button type="button" onClick={() => setEditing(p)} className="text-[#9f2089] font-semibold hover:underline">Edit</button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/admin/products/${p.id}`, { method: 'DELETE', isAdmin: true });
                        load();
                      }}
                      className="text-rose-600 hover:underline"
                    >
                      Archive
                    </button>
                  </td>
                </tr>
              );
            })
            )}
          </tbody>
        </table>
      </div>

      {/* Collapsible Variant Attribute Groups */}
      <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-800">
            Variant Attribute Groups ({attrGroups.length})
          </h3>
          <button
            type="button"
            onClick={() => setShowAttributes((v) => !v)}
            className="text-xs font-semibold text-[#9f2089] hover:underline"
          >
            {showAttributes ? 'Hide Attributes' : 'Manage Attributes'}
          </button>
        </div>
        {showAttributes && (
          <>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErrMsg('');
                const values = newAttr.valuesCsv
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((v) => ({ value: v.toLowerCase(), label: v }));
                await apiRequest('/admin/attributes', {
                  method: 'POST',
                  isAdmin: true,
                  body: JSON.stringify({
                    code: newAttr.code,
                    name: newAttr.name,
                    categorySlug: newAttr.categorySlug || null,
                    inputType: newAttr.inputType,
                    values,
                  }),
                });
                setNewAttr({ code: '', name: '', categorySlug: '', inputType: 'SELECT', valuesCsv: '' });
                setMsg('Attribute group saved');
                load();
              }}
              className="grid sm:grid-cols-6 gap-2"
            >
              <input required placeholder="Code (e.g. DRIVER_SIZE)" value={newAttr.code} onChange={(e) => setNewAttr({ ...newAttr, code: e.target.value.toUpperCase() })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase" />
              <input required placeholder="Label (e.g. Driver Size)" value={newAttr.name} onChange={(e) => setNewAttr({ ...newAttr, name: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
              <input placeholder="Category Slug (opt)" value={newAttr.categorySlug} onChange={(e) => setNewAttr({ ...newAttr, categorySlug: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
              <select value={newAttr.inputType} onChange={(e) => setNewAttr({ ...newAttr, inputType: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5">
                <option value="SELECT">SELECT</option>
                <option value="COLOR">COLOR</option>
                <option value="TEXT">TEXT</option>
              </select>
              <input placeholder="Values CSV (e.g. 40mm,50mm)" value={newAttr.valuesCsv} onChange={(e) => setNewAttr({ ...newAttr, valuesCsv: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
              <button className="rounded-lg bg-slate-900 font-semibold text-white px-3 py-1.5">+ Save Attribute Group</button>
            </form>
            {attrGroups.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attrGroups.map((ag: any) => (
                  <div key={ag.id} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 flex items-center gap-2">
                    <span>
                      <strong>{ag.name}</strong> ({ag.code}){ag.categorySlug ? ` [${ag.categorySlug}]` : ''}: {(ag.values || []).map((v: any) => v.label).join(', ')}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/admin/attributes/${ag.id}`, { method: 'DELETE', isAdmin: true });
                        load();
                      }}
                      className="text-rose-600 font-bold"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function CategoriesAdminModule() {
  const [items, setItems] = useState<any[]>([]);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [description, setDescription] = useState('');
  const [seoTitle, setSeoTitle] = useState('');

  const load = () => {
    apiRequest('/admin/categories', { isAdmin: true }).then(setItems).catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/categories', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify({ id: editId, name, parentId: parentId || null, description, seoTitle, isFeatured: true }),
          });
          setEditId(undefined);
          setName('');
          setParentId('');
          setDescription('');
          setSeoTitle('');
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-5 gap-3 text-xs"
      >
        <input required placeholder="Category Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <select value={parentId} onChange={(e) => setParentId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
          <option value="">Top-Level Department</option>
          {items.filter((c) => !c.parentId && c.id !== editId).map((c) => (
            <option key={c.id} value={c.id}>Subcategory of {c.name}</option>
          ))}
        </select>
        <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input placeholder="Category SEO Title" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">
          {editId ? 'Update Category' : '+ Save Category'}
        </button>
      </form>
      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        {items.map((c) => (
          <div key={c.id} className="p-4 flex justify-between items-center text-xs">
            <div>
              <p className="font-semibold text-slate-900">{c.name} <span className="font-mono text-slate-400">/{c.slug}</span> {!c.isActive && <span className="text-rose-600">(Inactive)</span>}</p>
              <p className="text-slate-500">{c.description}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-semibold">{c._count?.productRelations || 0} products</span>
              <button
                type="button"
                onClick={() => {
                  setEditId(c.id);
                  setName(c.name);
                  setParentId(c.parentId || '');
                  setDescription(c.description || '');
                  setSeoTitle(c.seoTitle || '');
                }}
                className="text-amber-700 font-semibold hover:underline"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/admin/categories/${c.id}`, { method: 'DELETE', isAdmin: true });
                  load();
                }}
                className="text-rose-600 hover:underline"
              >
                Deactivate
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BrandsAdminModule() {
  const [items, setItems] = useState<any[]>([]);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('IN');
  const [description, setDescription] = useState('');

  const load = () => {
    apiRequest('/admin/brands', { isAdmin: true }).then(setItems).catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiRequest('/admin/brands', {
            method: 'POST',
            isAdmin: true,
            body: JSON.stringify({ id: editId, name, countryCode, description, isFeatured: true }),
          });
          setEditId(undefined);
          setName('');
          setDescription('');
          load();
        }}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid sm:grid-cols-4 gap-3 text-xs"
      >
        <input required placeholder="Brand Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <input placeholder="Country (IN, DE...)" value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-slate-900 font-semibold text-white px-4 py-2">{editId ? 'Update Brand' : '+ Add Brand'}</button>
      </form>
      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        {items.map((b) => (
          <div key={b.id} className="p-4 flex justify-between items-center text-xs">
            <span className="font-semibold text-slate-900">{b.name} ({b.countryCode}) {!b.isActive && <span className="text-rose-600">(Inactive)</span>}</span>
            <div className="flex gap-3">
              <span>{b._count?.products || 0} products</span>
              <button type="button" onClick={() => { setEditId(b.id); setName(b.name); setCountryCode(b.countryCode || 'IN'); setDescription(b.description || ''); }} className="text-amber-700 font-semibold hover:underline">Edit</button>
              <button type="button" onClick={async () => { await apiRequest(`/admin/brands/${b.id}`, { method: 'DELETE', isAdmin: true }); load(); }} className="text-rose-600 hover:underline">Deactivate</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReviewsAdminModule() {
  const [reviews, setReviews] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const load = () => {
    apiRequest('/admin/reviews', { isAdmin: true }).then(setReviews).catch(() => undefined);
    apiRequest('/admin/questions', { isAdmin: true }).then(setQuestions).catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        <div className="p-4 font-bold text-sm text-slate-900">Product Reviews Moderation ({reviews.length})</div>
        {reviews.length === 0 ? (
          <p className="p-6 text-xs text-slate-500">No customer reviews submitted yet.</p>
        ) : (
          reviews.map((r) => (
            <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:justify-between sm:items-center text-xs gap-4">
              <div className="space-y-1.5">
                <p className="font-semibold text-slate-900">{r.title} ({r.rating} ★) — {r.product?.name}</p>
                <p className="text-slate-600">{r.body}</p>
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
                          className="h-20 w-32 rounded-lg border border-slate-200 bg-slate-900 object-cover"
                        />
                      ) : (
                        <a key={m.id} href={m.url} target="_blank" rel="noreferrer">
                          <img
                            src={m.url}
                            alt={r.title}
                            className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
                          />
                        </a>
                      ),
                    )}
                  </div>
                )}
                <p className="text-slate-400">By {r.user?.email} • Status: {r.status}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={async () => { await apiRequest(`/admin/reviews/${r.id}`, { method: 'PATCH', isAdmin: true, body: JSON.stringify({ status: 'APPROVED' }) }); load(); }} className="rounded-lg bg-emerald-700 px-3 py-1 text-white font-semibold">Approve</button>
                <button type="button" onClick={async () => { await apiRequest(`/admin/reviews/${r.id}`, { method: 'PATCH', isAdmin: true, body: JSON.stringify({ status: 'REJECTED' }) }); load(); }} className="rounded-lg border border-rose-300 px-3 py-1 text-rose-700 font-semibold">Reject</button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        <div className="p-4 font-bold text-sm text-slate-900">Customer Product Q&A ({questions.length})</div>
        {questions.length === 0 ? (
          <p className="p-6 text-xs text-slate-500">No product questions asked yet.</p>
        ) : (
          questions.map((q) => (
            <div key={q.id} className="p-4 space-y-2 text-xs">
              <p className="font-semibold text-slate-900">Q: {q.question} <span className="text-slate-400">({q.product?.name})</span></p>
              {q.answer && <p className="text-emerald-700">Answered: {q.answer}</p>}
              <div className="flex gap-2">
                <input
                  placeholder="Write specialist answer..."
                  value={answers[q.id] || ''}
                  onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!answers[q.id]?.trim()) return;
                    await apiRequest(`/admin/questions/${q.id}`, {
                      method: 'PATCH',
                      isAdmin: true,
                      body: JSON.stringify({ answer: answers[q.id] }),
                    });
                    setAnswers({ ...answers, [q.id]: '' });
                    load();
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
                >
                  Publish Answer
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
