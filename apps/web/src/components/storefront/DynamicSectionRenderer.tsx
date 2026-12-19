'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, PlayCircle, ShieldCheck, Sparkles, Star, Timer } from 'lucide-react';
import { ProductCard } from './ProductCard';
import { RevealOnScroll } from './MotionPrimitives';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export function DynamicSectionRenderer({
  section,
  products,
  categories,
  brands,
  posts,
}: {
  section: any;
  products: any[];
  categories: any[];
  brands: any[];
  posts: any[];
}) {
  const { country, showToast } = useStore();
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [email, setEmail] = useState('');

  const settings = section.settings || {};
  const slidesCount = Array.isArray(settings.slides) ? settings.slides.length : 1;

  useEffect(() => {
    if (section.type !== 'hero_slider' || slidesCount <= 1 || paused) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slidesCount);
    }, 5500);
    return () => clearInterval(timer);
  }, [section.type, slidesCount, paused]);

  const style = {
    backgroundColor: section.backgroundColor || undefined,
    color: section.textColor || undefined,
  };

  switch (section.type) {
    case 'announcement_bar':
      return (
        <div style={style} className="tisuka-shimmer-wrap py-2.5 px-4 text-center text-xs sm:text-sm font-medium animate-fade-up">
          <span className="inline-flex items-center gap-2 justify-center">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-ping shrink-0" />
            <span>{section.title}</span>
          </span>
          {settings.ctaUrl && (
            <Link
              href={settings.ctaUrl}
              className="group ml-3 inline-flex items-center gap-1 underline underline-offset-4 text-amber-400 hover:text-amber-300 transition-colors"
            >
              <span>{settings.ctaLabel || 'Explore'}</span>
              <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
      );

    case 'promo_banner':
      return (
        <RevealOnScroll>
          <section style={style} className="tisuka-shimmer-wrap relative overflow-hidden py-8 border-y border-stone-200 animate-gradient-shift">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 relative">
              <div className="animate-fade-up">
                <h2 className="font-editorial text-2xl font-bold">{section.title}</h2>
                {section.subtitle && <p className="text-sm opacity-80 mt-0.5">{section.subtitle}</p>}
              </div>
              <Link
                href={settings.ctaUrl || '/products'}
                className="group inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-500 hover:-translate-y-0.5 transition-all duration-300 shrink-0 shadow-sm"
              >
                <span>{settings.ctaLabel || 'Shop Offer'}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </section>
        </RevealOnScroll>
      );

    case 'hero_slider': {
      const slides: any[] = settings.slides || [
        {
          badge: 'Flagship Collection',
          headline: section.title,
          subheadline: section.subtitle,
          ctaLabel: 'Shop Collection',
          ctaUrl: '/products',
          imageUrl: '/images/products/headphones-obsidian.svg',
        },
      ];
      const activeIndex = slideIdx % slides.length;
      const active = slides[activeIndex];
      return (
        <section
          style={style}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          className="relative overflow-hidden py-12 lg:py-20 animate-gradient-shift"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 right-10 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl animate-float-slow"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-fuchsia-300/15 blur-3xl animate-float-slow"
          />
          <div
            key={`hero-slide-${activeIndex}`}
            className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-center"
          >
            <div className="lg:col-span-7 space-y-6">
              {active.badge && (
                <span className="tisuka-shimmer-wrap animate-fade-up inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1 text-xs font-semibold text-amber-900 shadow-sm">
                  <Sparkles className="h-3.5 w-3.5 animate-pulse" /> {active.badge}
                </span>
              )}
              <h1
                style={{ animationDelay: '90ms' }}
                className="animate-fade-up font-editorial text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08]"
              >
                {active.headline}
              </h1>
              <p
                style={{ animationDelay: '170ms' }}
                className="animate-fade-up text-base sm:text-lg opacity-80 max-w-2xl leading-relaxed"
              >
                {active.subheadline}
              </p>
              <div
                style={{ animationDelay: '250ms' }}
                className="animate-fade-up flex flex-wrap gap-3 pt-2"
              >
                <Link
                  href={active.ctaUrl || '/products'}
                  className="group tisuka-shimmer-wrap inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white hover:bg-amber-700 hover:-translate-y-0.5 transition-all duration-300 shadow-sm"
                >
                  <span>{active.ctaLabel || 'Shop Now'}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
                {active.secondaryUrl && (
                  <Link
                    href={active.secondaryUrl}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-900 hover:bg-stone-100 hover:-translate-y-0.5 transition-all duration-300"
                  >
                    {active.secondaryLabel}
                  </Link>
                )}
              </div>
              {slides.length > 1 && (
                <div className="flex gap-2 pt-2">
                  {slides.map((_: any, i: number) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSlideIdx(i)}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        i === activeIndex ? 'w-8 bg-slate-900' : 'w-2 bg-slate-300 hover:bg-slate-400'
                      }`}
                      aria-label={`Slide ${i + 1}`}
                    />
                  ))}
                </div>
              )}
            </div>
            <div className="lg:col-span-5">
              <div className="animate-scale-in rounded-3xl overflow-hidden shadow-2xl border border-stone-200 bg-white group">
                <img
                  src={active.imageUrl || '/images/products/headphones-obsidian.svg'}
                  alt={active.headline || 'Tisuka Flagship Collection'}
                  fetchPriority="high"
                  decoding="async"
                  className="w-full aspect-[4/5] object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </div>
            </div>
          </div>
        </section>
      );
    }

    case 'featured_categories': {
      const topCats = categories.filter((c) => !c.parentId).slice(0, settings.limit || 6);
      return (
        <RevealOnScroll>
          <section style={style} className="py-14">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="flex items-end justify-between mb-8">
                <div>
                  <h2 className="font-editorial text-3xl font-bold">{section.title}</h2>
                  <p className="mt-1 text-sm opacity-75">{section.subtitle}</p>
                </div>
                <Link href="/categories" className="text-sm font-semibold text-amber-700 hover:underline transition-colors">
                  View All →
                </Link>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {topCats.map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/categories/${cat.slug}`}
                    className="group rounded-2xl overflow-hidden border border-stone-200 bg-white hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                  >
                    <img
                      src={cat.imageUrl || '/images/categories/audio.svg'}
                      alt={cat.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full aspect-[3/2] object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                    <div className="p-3">
                      <p className="font-semibold text-sm text-slate-900">{cat.name}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </RevealOnScroll>
      );
    }

    case 'product_collection':
    case 'product_bundles':
    case 'frequently_bought_together':
    case 'custom_grid': {
      const limit = settings.limit || 4;
      let list = products;
      if (section.type === 'product_bundles') {
        list = products.filter((p) => p.productType === 'BUNDLE');
      } else if (settings.filter === 'best_sellers') {
        list = [...products].reverse();
      }
      const items = list.slice(0, limit);
      if (items.length === 0) return null;

      return (
        <RevealOnScroll>
          <section style={style} className="py-14">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="flex items-end justify-between mb-8">
                <div>
                  <h2 className="font-editorial text-3xl font-bold">{section.title}</h2>
                  <p className="mt-1 text-sm opacity-75">{section.subtitle}</p>
                </div>
                <Link href="/products" className="text-sm font-semibold text-amber-700 hover:underline transition-colors">
                  Shop All →
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                {items.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </div>
          </section>
        </RevealOnScroll>
      );
    }

    case 'flash_sale':
      return (
        <RevealOnScroll>
          <section style={style} className="tisuka-shimmer-wrap relative overflow-hidden py-14 animate-gradient-shift">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 relative">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 text-amber-300 px-3 py-1 text-xs font-semibold animate-pulse">
                  <Timer className="h-3.5 w-3.5" /> {settings.badge || 'Limited Offer'}
                </span>
                <h2 className="font-editorial text-3xl font-bold">{section.title}</h2>
                <p className="text-sm opacity-80 max-w-xl">{section.subtitle}</p>
              </div>
              <div className="flex items-center gap-4">
                {settings.couponCode && (
                  <div className="rounded-xl border border-amber-400/40 bg-slate-900/50 px-5 py-3 text-center hover:scale-105 transition-transform duration-300">
                    <p className="text-[11px] uppercase tracking-wider opacity-70">Prepaid Code</p>
                    <p className="text-lg font-mono font-bold text-amber-400">{settings.couponCode}</p>
                  </div>
                )}
                <Link
                  href="/products"
                  className="group inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-6 py-3.5 text-sm font-semibold text-white hover:bg-amber-500 hover:-translate-y-0.5 transition-all duration-300 shadow-sm"
                >
                  <span>Shop Offer</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            </div>
          </section>
        </RevealOnScroll>
      );

    case 'popular_brands':
      return (
        <RevealOnScroll>
          <section style={style} className="py-14">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="text-center max-w-2xl mx-auto mb-10">
                <h2 className="font-editorial text-3xl font-bold">{section.title}</h2>
                <p className="mt-1 text-sm opacity-75">{section.subtitle}</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {brands.slice(0, 5).map((b) => (
                  <Link
                    key={b.id}
                    href={`/brands/${b.slug}`}
                    className="rounded-xl border border-stone-200 bg-white p-4 flex flex-col items-center justify-center hover:border-amber-500 hover:-translate-y-1 hover:shadow-md transition-all duration-300"
                  >
                    <img
                      src={b.logoUrl || `/images/brands/${b.slug}.svg`}
                      alt={b.name}
                      loading="lazy"
                      decoding="async"
                      className="h-14 object-contain"
                    />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </RevealOnScroll>
      );

    case 'trust_badges':
      return (
        <RevealOnScroll>
          <section style={style} className="py-14 border-y border-stone-200">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="text-center max-w-2xl mx-auto mb-10">
                <h2 className="font-editorial text-3xl font-bold">{section.title}</h2>
                <p className="mt-1 text-sm opacity-75">{section.subtitle}</p>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {(settings.items || []).map((it: any, idx: number) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-white border border-stone-200 p-6 space-y-2 hover:-translate-y-1 hover:shadow-md transition-all duration-300"
                  >
                    <ShieldCheck className="h-6 w-6 text-amber-700" />
                    <h3 className="font-semibold text-slate-900">{it.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{it.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </RevealOnScroll>
      );

    case 'video_showcase':
      return (
        <RevealOnScroll>
          <section style={style} className="py-14">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid md:grid-cols-2 gap-8 items-center">
              <div className="space-y-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700">
                  <PlayCircle className="h-4 w-4 animate-pulse" /> Atelier Film
                </span>
                <h2 className="font-editorial text-3xl font-bold">{section.title}</h2>
                <p className="text-sm opacity-80 leading-relaxed">{section.subtitle}</p>
                <Link href={settings.ctaUrl || '/products'} className="inline-block rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 transition-colors">
                  {settings.ctaLabel || 'Explore Craftsmanship'}
                </Link>
              </div>
              <div className="rounded-2xl overflow-hidden border border-stone-200 bg-slate-900 aspect-video flex items-center justify-center shadow-lg hover:shadow-xl transition-shadow">
                {settings.videoUrl ? (
                  <video src={settings.videoUrl} controls className="w-full h-full object-cover" />
                ) : (
                  <img
                    src="/images/products/watch-meridian.svg"
                    alt={section.title || 'Tisuka Atelier Showcase'}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover opacity-90 hover:scale-105 transition-transform duration-700"
                  />
                )}
              </div>
            </div>
          </section>
        </RevealOnScroll>
      );

    case 'testimonials':
      return (
        <RevealOnScroll>
          <section style={style} className="py-14">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <h2 className="font-editorial text-3xl font-bold text-center mb-8">{section.title}</h2>
              <div className="grid md:grid-cols-3 gap-6">
                {(settings.items || []).map((t: any, idx: number) => (
                  <div key={idx} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-2 hover:-translate-y-1 hover:shadow-md transition-all duration-300">
                    <div className="flex gap-1 text-amber-500">
                      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className="h-4 w-4 fill-amber-500" />)}
                    </div>
                    <p className="text-sm text-slate-700">{t.quote}</p>
                    <p className="text-xs font-semibold text-slate-900">{t.author}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </RevealOnScroll>
      );

    case 'blog_highlights':
      if (!posts || posts.length === 0) return null;
      return (
        <RevealOnScroll>
          <section style={style} className="py-14">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="flex items-end justify-between mb-8">
                <div>
                  <h2 className="font-editorial text-3xl font-bold">{section.title}</h2>
                  <p className="mt-1 text-sm opacity-75">{section.subtitle}</p>
                </div>
                <Link href="/blog" className="text-sm font-semibold text-amber-700 hover:underline">
                  Read Journal →
                </Link>
              </div>
              <div className="grid md:grid-cols-2 gap-6">
                {posts.slice(0, settings.limit || 3).map((post) => (
                  <Link
                    key={post.id}
                    href={`/blog/${post.slug}`}
                    className="group rounded-2xl border border-stone-200 bg-white overflow-hidden grid sm:grid-cols-5 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                  >
                    <img
                      src={post.coverImageUrl || '/images/products/placeholder.svg'}
                      alt={post.title}
                      loading="lazy"
                      decoding="async"
                      className="sm:col-span-2 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="sm:col-span-3 p-6 flex flex-col justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                          {post.category?.name || 'Journal'}
                        </p>
                        <h3 className="mt-2 font-editorial text-xl font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                          {post.title}
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 line-clamp-2">{post.excerpt}</p>
                      </div>
                      <p className="mt-4 text-xs text-slate-500">{post.authorName}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </RevealOnScroll>
      );

    case 'newsletter':
      return (
        <RevealOnScroll>
          <section style={style} className="py-14">
          <div className="mx-auto max-w-3xl px-4 text-center space-y-4">
            <h2 className="font-editorial text-3xl font-bold">{section.title}</h2>
            <p className="text-sm opacity-80">{section.subtitle}</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!email.trim()) return;
                await apiRequest('/newsletter/subscribe', {
                  method: 'POST',
                  body: JSON.stringify({ email: email.trim(), countryCode: country }),
                });
                setEmail('');
                showToast('Subscribed successfully');
              }}
              className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto pt-2"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="flex-1 rounded-xl px-4 py-3 text-sm text-slate-900 bg-white border border-stone-300"
              />
              <button className="rounded-xl bg-amber-600 px-6 py-3 text-sm font-semibold text-white hover:bg-amber-500 hover:-translate-y-0.5 transition-all duration-300">
                {settings.buttonText || 'Subscribe'}
              </button>
            </form>
          </div>
        </section>
        </RevealOnScroll>
      );

    case 'rich_editorial':
    case 'faq_block':
    default:
      return (
        <RevealOnScroll>
          <section style={style} className="py-12">
            <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-3">
              <h2 className="font-editorial text-2xl font-bold">{section.title}</h2>
              {section.subtitle && <p className="text-sm opacity-80 leading-relaxed">{section.subtitle}</p>}
              {Array.isArray(settings.items) && (
                <div className="space-y-3 pt-2">
                  {settings.items.map((it: any, idx: number) => (
                    <div key={idx} className="rounded-xl border border-stone-200 bg-white p-4 hover:shadow-sm transition-shadow">
                      <p className="font-semibold text-sm text-slate-900">{it.q || it.title}</p>
                      <p className="text-sm text-slate-600 mt-1">{it.a || it.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </RevealOnScroll>
      );
  }
}
