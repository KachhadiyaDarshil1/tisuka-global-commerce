'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';

export function PolicyPageView({
  slug,
  title,
  subtitle,
  sections,
}: {
  slug?: string;
  title: string;
  subtitle: string;
  sections: Array<{ heading: string; body: string }>;
}) {
  const [cmsSections, setCmsSections] = useState<any[] | null>(null);
  const [cmsTitle, setCmsTitle] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    apiRequest(`/pages/${slug}`)
      .then((pg) => {
        if (pg?.title) setCmsTitle(pg.title);
        if (pg?.sections?.length > 0) setCmsSections(pg.sections);
      })
      .catch(() => undefined);
  }, [slug]);

  const activeSections =
    cmsSections && cmsSections.length > 0
      ? cmsSections.map((s) => ({ heading: s.title || s.type, body: s.subtitle || '' }))
      : sections;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="border-b border-stone-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
          Tisuka Official Policy
        </p>
        <h1 className="mt-2 font-editorial text-4xl font-bold text-slate-900">
          {cmsTitle || title}
        </h1>
        <p className="mt-2 text-slate-600">{subtitle}</p>
      </div>
      <div className="space-y-6">
        {activeSections.map((s, i) => (
          <section key={i} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-2">
            <h2 className="font-editorial text-xl font-bold text-slate-900">{s.heading}</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{s.body}</p>
          </section>
        ))}
      </div>
      <div className="pt-4 text-sm text-slate-600">
        Need further clarification? <Link href="/contact" className="font-semibold text-amber-700 hover:underline">Contact our Concierge Team →</Link>
      </div>
    </div>
  );
}
