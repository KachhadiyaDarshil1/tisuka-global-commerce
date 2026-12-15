'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Copy,
  Eye,
  EyeOff,
  Monitor,
  RotateCcw,
  Save,
  Smartphone,
  Tablet,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { SECTION_TYPES } from '@gcp/shared';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiRequest } from '@/lib/api';

export default function VisualWebsiteBuilderPage() {
  const [slug, setSlug] = useState('home');
  const [pages, setPages] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [versions, setVersions] = useState<any[]>([]);
  const [reusable, setReusable] = useState<any[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [settingsJsonText, setSettingsJsonText] = useState('{}');
  const [theme, setTheme] = useState<any>({
    brandName: 'Tisuka',
    logoUrl: '/images/tisuka-logo.png',
    primaryColor: '#0f172a',
    accentColor: '#b45309',
    backgroundColor: '#fafaf9',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
    mutedTextColor: '#475569',
    headingFont: 'Playfair Display, Georgia, serif',
    bodyFont: 'Plus Jakarta Sans, Inter, system-ui, sans-serif',
    borderRadius: 'md',
    buttonStyle: 'solid',
    productCardStyle: 'elevated',
    imageRatio: '4:5',
    headerSticky: true,
    animationsEnabled: true,
  });
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [tab, setTab] = useState<'sections' | 'theme' | 'revisions'>('sections');
  const [statusMsg, setStatusMsg] = useState('');

  const load = (targetSlug = slug) => {
    apiRequest(`/admin/pages?slug=${targetSlug}`, { isAdmin: true })
      .then((d) => {
        setPages(d.allPages || []);
        const secs = (d.page?.sections || []).map((s: any, idx: number) => ({
          ...s,
          id: s.id || `sec_${idx}_${Date.now()}`,
        }));
        setSections(secs);
        setVersions(d.page?.versions || []);
        setReusable(d.reusableSections || []);
        if (d.theme?.tokens) setTheme((prev: any) => ({ ...prev, ...d.theme.tokens }));
        if (secs[0]) setSettingsJsonText(JSON.stringify(secs[0].settings || {}, null, 2));
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    load(slug);
  }, [slug]);

  const selected = sections[selectedIdx];

  useEffect(() => {
    if (selected) {
      setSettingsJsonText(JSON.stringify(selected.settings || {}, null, 2));
    }
  }, [selectedIdx, sections.length]);

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setSections(copy);
    setSelectedIdx(target);
  };

  const duplicateSection = (idx: number) => {
    const src = sections[idx];
    const copy = [...sections];
    copy.splice(idx + 1, 0, {
      ...src,
      id: `sec_${Date.now()}`,
      title: `${src.title} (Copy)`,
    });
    setSections(copy);
  };

  const addSection = (type: string) => {
    const next = {
      id: `sec_${Date.now()}`,
      type,
      title: `New ${type.replace(/_/g, ' ')}`,
      subtitle: 'Configured in Visual Website Builder',
      isVisible: true,
      sortOrder: sections.length,
      backgroundColor: '#ffffff',
      textColor: '#0f172a',
      paddingY: 'lg',
      settings: {},
    };
    setSections([...sections, next]);
    setSelectedIdx(sections.length);
  };

  const saveSections = async (publish: boolean) => {
    setStatusMsg(publish ? 'Publishing live...' : 'Saving draft...');
    try {
      const res = await apiRequest(`/admin/pages/${slug}/sections`, {
        method: 'PUT',
        isAdmin: true,
        body: JSON.stringify({ sections, publish }),
      });
      if (res.approvalRequested) {
        setStatusMsg('Draft saved & Publish Approval Request submitted to Super Admin!');
      } else {
        setStatusMsg(publish ? 'Published to live storefront!' : 'Draft saved.');
      }
      load(slug);
    } catch (err: any) {
      setStatusMsg(err.message);
    }
  };

  const saveTheme = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/admin/theme', {
      method: 'PUT',
      isAdmin: true,
      body: JSON.stringify(theme),
    });
    setStatusMsg('Global Design System updated on live storefront!');
  };

  const previewWidth =
    viewport === 'mobile' ? 'max-w-[390px]' : viewport === 'tablet' ? 'max-w-[768px]' : 'w-full';

  return (
    <AdminShell
      title="Visual Website Builder & Theme Studio"
      subtitle="Schema-driven page composer, section schedules, reusable blocks, responsive preview, revision rollback, and global design tokens."
    >
      {/* Top Toolbar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
          >
            {pages.map((p) => (
              <option key={p.id} value={p.slug}>
                Page: {p.title} (/{p.slug === 'home' ? '' : p.slug})
              </option>
            ))}
          </select>
          <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setTab('sections')}
              className={`px-3 py-1.5 font-semibold ${tab === 'sections' ? 'bg-slate-900 text-white' : 'bg-white'}`}
            >
              Sections
            </button>
            <button
              type="button"
              onClick={() => setTab('theme')}
              className={`px-3 py-1.5 font-semibold ${tab === 'theme' ? 'bg-slate-900 text-white' : 'bg-white'}`}
            >
              Global Design
            </button>
            <button
              type="button"
              onClick={() => setTab('revisions')}
              className={`px-3 py-1.5 font-semibold ${tab === 'revisions' ? 'bg-slate-900 text-white' : 'bg-white'}`}
            >
              Revisions ({versions.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-slate-300 p-0.5 bg-slate-50">
            <button type="button" onClick={() => setViewport('desktop')} className={`p-1.5 rounded ${viewport === 'desktop' ? 'bg-white shadow' : ''}`} title="Desktop">
              <Monitor className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setViewport('tablet')} className={`p-1.5 rounded ${viewport === 'tablet' ? 'bg-white shadow' : ''}`} title="Tablet">
              <Tablet className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setViewport('mobile')} className={`p-1.5 rounded ${viewport === 'mobile' ? 'bg-white shadow' : ''}`} title="Mobile">
              <Smartphone className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => saveSections(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-50"
          >
            <Save className="h-3.5 w-3.5" /> Save Draft
          </button>
          <button
            type="button"
            onClick={() => saveSections(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
          >
            <UploadCloud className="h-3.5 w-3.5" /> Publish Live
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-800">
          {statusMsg}
        </div>
      )}

      {tab === 'theme' ? (
        <form onSubmit={saveTheme} className="rounded-2xl bg-white border border-slate-200 p-6 max-w-3xl space-y-4">
          <h2 className="font-bold text-slate-900">Global Design System Tokens</h2>
          <div className="grid sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Brand Name</label>
              <input value={theme.brandName || ''} onChange={(e) => setTheme({ ...theme, brandName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Logo URL</label>
              <input value={theme.logoUrl || '/images/tisuka-logo.png'} onChange={(e) => setTheme({ ...theme, logoUrl: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-[11px]" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Heading Font</label>
              <input value={theme.headingFont || ''} onChange={(e) => setTheme({ ...theme, headingFont: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Body Font</label>
              <input value={theme.bodyFont || ''} onChange={(e) => setTheme({ ...theme, bodyFont: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Primary Color</label>
              <input type="color" value={theme.primaryColor || '#0f172a'} onChange={(e) => setTheme({ ...theme, primaryColor: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Accent Color</label>
              <input type="color" value={theme.accentColor || '#b45309'} onChange={(e) => setTheme({ ...theme, accentColor: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Page Background</label>
              <input type="color" value={theme.backgroundColor || '#fafaf9'} onChange={(e) => setTheme({ ...theme, backgroundColor: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Surface Color</label>
              <input type="color" value={theme.surfaceColor || '#ffffff'} onChange={(e) => setTheme({ ...theme, surfaceColor: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Text Color</label>
              <input type="color" value={theme.textColor || '#0f172a'} onChange={(e) => setTheme({ ...theme, textColor: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Muted Text Color</label>
              <input type="color" value={theme.mutedTextColor || '#475569'} onChange={(e) => setTheme({ ...theme, mutedTextColor: e.target.value })} className="w-full h-9 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Product Card Style</label>
              <select value={theme.productCardStyle || 'elevated'} onChange={(e) => setTheme({ ...theme, productCardStyle: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="minimal">Minimal</option>
                <option value="elevated">Elevated</option>
                <option value="bordered">Bordered</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Button Style</label>
              <select value={theme.buttonStyle || 'solid'} onChange={(e) => setTheme({ ...theme, buttonStyle: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="solid">Solid</option>
                <option value="outline">Outline</option>
                <option value="pill">Pill</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Product Image Ratio</label>
              <select value={theme.imageRatio || '4:5'} onChange={(e) => setTheme({ ...theme, imageRatio: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="4:5">4:5 Editorial</option>
                <option value="1:1">1:1 Square</option>
                <option value="3:4">3:4 Classic</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Border Radius</label>
              <select value={theme.borderRadius || 'md'} onChange={(e) => setTheme({ ...theme, borderRadius: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="none">Sharp</option>
                <option value="sm">Small</option>
                <option value="md">Medium</option>
                <option value="lg">Large</option>
                <option value="full">Full</option>
              </select>
            </div>
            <label className="flex items-center gap-2 pt-5">
              <input type="checkbox" checked={theme.headerSticky !== false} onChange={(e) => setTheme({ ...theme, headerSticky: e.target.checked })} />
              <span className="font-semibold">Sticky Header</span>
            </label>
            <label className="flex items-center gap-2 pt-5">
              <input type="checkbox" checked={theme.animationsEnabled !== false} onChange={(e) => setTheme({ ...theme, animationsEnabled: e.target.checked })} />
              <span className="font-semibold">Smooth Animations</span>
            </label>
          </div>
          <button className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white">
            Apply Global Design to Storefront
          </button>
        </form>
      ) : tab === 'revisions' ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
          <h2 className="font-bold text-slate-900 text-sm">Page Revision History & Rollback</h2>
          {versions.map((v) => (
            <div key={v.id} className="flex items-center justify-between border-b border-slate-100 py-3 text-xs">
              <div>
                <p className="font-semibold text-slate-900">
                  Version #{v.versionNum} ({v.status})
                </p>
                <p className="text-slate-500">{new Date(v.createdAt).toLocaleString()}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/admin/pages/${slug}/rollback/${v.id}`, {
                    method: 'POST',
                    isAdmin: true,
                  });
                  setStatusMsg(`Rolled back to Version #${v.versionNum}`);
                  load(slug);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restore & Publish
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left: Sections Stack + Inspector */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h2 className="font-bold text-xs uppercase tracking-wider text-slate-500">
                  Page Sections ({sections.length})
                </h2>
                <div className="flex gap-1.5">
                  <select
                    onChange={(e) => {
                      if (e.target.value) addSection(e.target.value);
                      e.target.value = '';
                    }}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-amber-700"
                  >
                    <option value="">+ Add Section</option>
                    {SECTION_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  {reusable.length > 0 && (
                    <select
                      onChange={(e) => {
                        const found = reusable.find((r) => r.id === e.target.value);
                        if (found) {
                          setSections([...sections, { ...found.config, id: `sec_${Date.now()}` }]);
                        }
                        e.target.value = '';
                      }}
                      className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
                    >
                      <option value="">+ Reusable</option>
                      {reusable.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 max-h-[300px] overflow-y-auto">
                {sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    onClick={() => setSelectedIdx(idx)}
                    className={`rounded-xl border p-2.5 cursor-pointer flex items-center justify-between gap-2 text-xs ${
                      selectedIdx === idx
                        ? 'border-amber-600 bg-amber-50/60'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{sec.title || sec.type}</p>
                      <p className="text-[11px] font-mono text-slate-500">{sec.type}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={(e) => { e.stopPropagation(); moveSection(idx, -1); }} className="p-1 hover:bg-white rounded"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); moveSection(idx, 1); }} className="p-1 hover:bg-white rounded"><ArrowDown className="h-3.5 w-3.5" /></button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const copy = [...sections];
                          copy[idx] = { ...copy[idx], isVisible: !copy[idx].isVisible };
                          setSections(copy);
                        }}
                        className="p-1 hover:bg-white rounded"
                      >
                        {sec.isVisible ? <Eye className="h-3.5 w-3.5 text-emerald-600" /> : <EyeOff className="h-3.5 w-3.5 text-slate-400" />}
                      </button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); duplicateSection(idx); }} className="p-1 hover:bg-white rounded"><Copy className="h-3.5 w-3.5" /></button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSections(sections.filter((_, i) => i !== idx));
                          setSelectedIdx(0);
                        }}
                        className="p-1 hover:bg-white rounded text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Selected Section Full Inspector */}
            {selected && (
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">Edit Section: {selected.type}</h3>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/admin/reusable-sections', {
                        method: 'POST',
                        isAdmin: true,
                        body: JSON.stringify({
                          name: selected.title || selected.type,
                          type: selected.type,
                          config: selected,
                        }),
                      });
                      setStatusMsg('Saved to Reusable Section Library');
                      load(slug);
                    }}
                    className="inline-flex items-center gap-1 text-amber-700 font-semibold hover:underline"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" /> Save Reusable
                  </button>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Heading / Text</label>
                  <input
                    value={selected.title || ''}
                    onChange={(e) => {
                      const copy = [...sections];
                      copy[selectedIdx] = { ...selected, title: e.target.value };
                      setSections(copy);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Subtitle / Body</label>
                  <textarea
                    rows={2}
                    value={selected.subtitle || ''}
                    onChange={(e) => {
                      const copy = [...sections];
                      copy[selectedIdx] = { ...selected, subtitle: e.target.value };
                      setSections(copy);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">Background</label>
                    <input
                      type="color"
                      value={selected.backgroundColor || '#ffffff'}
                      onChange={(e) => {
                        const copy = [...sections];
                        copy[selectedIdx] = { ...selected, backgroundColor: e.target.value };
                        setSections(copy);
                      }}
                      className="w-full h-8 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Text Color</label>
                    <input
                      type="color"
                      value={selected.textColor || '#0f172a'}
                      onChange={(e) => {
                        const copy = [...sections];
                        copy[selectedIdx] = { ...selected, textColor: e.target.value };
                        setSections(copy);
                      }}
                      className="w-full h-8 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Padding</label>
                    <select
                      value={selected.paddingY || 'lg'}
                      onChange={(e) => {
                        const copy = [...sections];
                        copy[selectedIdx] = { ...selected, paddingY: e.target.value };
                        setSections(copy);
                      }}
                      className="w-full h-8 rounded border border-slate-300 px-2"
                    >
                      {['sm', 'md', 'lg', 'xl'].map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">Schedule Start (UTC)</label>
                    <input
                      type="datetime-local"
                      value={selected.scheduledStartAt ? String(selected.scheduledStartAt).slice(0, 16) : ''}
                      onChange={(e) => {
                        const copy = [...sections];
                        copy[selectedIdx] = {
                          ...selected,
                          scheduledStartAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                        };
                        setSections(copy);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Schedule End (UTC)</label>
                    <input
                      type="datetime-local"
                      value={selected.scheduledEndAt ? String(selected.scheduledEndAt).slice(0, 16) : ''}
                      onChange={(e) => {
                        const copy = [...sections];
                        copy[selectedIdx] = {
                          ...selected,
                          scheduledEndAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                        };
                        setSections(copy);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Section Settings JSON (links, images, slides, filters)</label>
                  <textarea
                    rows={4}
                    value={settingsJsonText}
                    onChange={(e) => {
                      setSettingsJsonText(e.target.value);
                      try {
                        const parsed = JSON.parse(e.target.value);
                        const copy = [...sections];
                        copy[selectedIdx] = { ...selected, settings: parsed };
                        setSections(copy);
                      } catch {
                        // keep editing until valid JSON
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-[11px]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Responsive Canvas Preview */}
          <div className="lg:col-span-7 rounded-2xl bg-slate-200/70 border border-slate-300 p-4 flex justify-center overflow-auto">
            <div className={`${previewWidth} transition-all bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-300`}>
              {sections
                .filter((s) => s.isVisible)
                .map((s) => (
                  <div
                    key={s.id}
                    style={{
                      backgroundColor: s.backgroundColor || '#ffffff',
                      color: s.textColor || '#0f172a',
                    }}
                    className="p-6 border-b border-black/5"
                  >
                    <p className="text-[10px] font-mono uppercase opacity-60 mb-1">
                      [{s.type}]
                    </p>
                    <h4 className="font-editorial text-lg font-bold">{s.title}</h4>
                    {s.subtitle && <p className="text-xs opacity-80 mt-1">{s.subtitle}</p>}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
