'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  Heart,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  RotateCcw,
  Award,
  Camera,
  Video,
  X,
  Check,
  Loader2,
  Upload,
} from 'lucide-react';
import { formatMoney } from '@gcp/shared';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { ProductCard } from '@/components/storefront/ProductCard';

export default function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { country, currency, addToCart, customer, trackRecent, showToast } = useStore();

  const [product, setProduct] = useState<any>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState('');
  const [zoomed, setZoomed] = useState(false);

  const [postalCode, setPostalCode] = useState('');
  const [serviceability, setServiceability] = useState<any>(null);

  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewMedia, setReviewMedia] = useState<
    { id?: string; url: string; type: 'IMAGE' | 'VIDEO'; mimeType?: string }[]
  >([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [reviewMediaErr, setReviewMediaErr] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [addingToBag, setAddingToBag] = useState(false);
  const [addedToBag, setAddedToBag] = useState(false);
  const [questionText, setQuestionText] = useState('');

  const loadProduct = () => {
    if (!slug) return;
    apiRequest(`/products/${slug}?country=${country}&currency=${currency}`)
      .then((p) => {
        setProduct(p);
        setActiveImage(p.primaryImage || '');
        const defVar = p.variants?.find((v: any) => v.isDefault) || p.variants?.[0];
        if (defVar) setSelectedVariantId(defVar.id);
        trackRecent(p.id);
      })
      .catch(() => setProduct(null));
  };

  useEffect(() => {
    loadProduct();
  }, [slug, country, currency]);

  if (!product) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center">
        <p className="text-slate-600">Loading product details...</p>
      </div>
    );
  }

  const activeVariant =
    product.variants?.find((v: any) => v.id === selectedVariantId) ||
    product.variants?.[0];
  const displayPrice = activeVariant?.price ?? product.price;
  const displayMrp = activeVariant?.mrp ?? product.mrp;

  const checkPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postalCode.trim()) return;
    const res = await apiRequest(
      `/shipping/serviceability?postalCode=${encodeURIComponent(postalCode)}&country=${country}`,
    );
    setServiceability(res);
  };

  const handleReviewMediaFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!customer) {
      showToast('Please sign in to upload review photos or videos');
      return;
    }
    setReviewMediaErr('');
    setUploadingMedia(true);
    try {
      const remainingSlots = Math.max(0, 8 - reviewMedia.length);
      const batch = Array.from(files).slice(0, remainingSlots);
      for (const file of batch) {
        const fd = new FormData();
        fd.append('file', file);
        const uploaded = await apiRequest('/reviews/media/upload', {
          method: 'POST',
          body: fd,
        });
        setReviewMedia((prev) => [
          ...prev,
          {
            id: uploaded.id,
            url: uploaded.url,
            type: uploaded.type === 'VIDEO' ? 'VIDEO' : 'IMAGE',
            mimeType: uploaded.mimeType,
          },
        ]);
      }
      if (files.length > remainingSlots) {
        setReviewMediaErr('Maximum 8 photos/videos allowed per review.');
      }
    } catch (err: any) {
      setReviewMediaErr(err?.message || 'Failed to upload photo or video');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) {
      showToast('Please sign in to submit a review');
      return;
    }
    await apiRequest('/reviews', {
      method: 'POST',
      body: JSON.stringify({
        productId: product.id,
        rating: reviewRating,
        title: reviewTitle,
        body: reviewBody,
        media: reviewMedia.map((m) => ({
          url: m.url,
          type: m.type,
          mimeType: m.mimeType,
        })),
      }),
    });
    setReviewTitle('');
    setReviewBody('');
    setReviewMedia([]);
    setReviewMediaErr('');
    showToast('Review published! You can submit another review anytime.');
    loadProduct();
  };

  const handleAddToBagClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setAddingToBag(true);
    try {
      await addToCart(product.id, activeVariant?.id, qty, {
        rect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
        imageUrl: activeImage || product.primaryImage,
      });
      setAddedToBag(true);
      setTimeout(() => setAddedToBag(false), 1500);
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setAddingToBag(false);
    }
  };

  const handleQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    await apiRequest(`/products/${product.id}/questions`, {
      method: 'POST',
      body: JSON.stringify({ question: questionText }),
    });
    setQuestionText('');
    showToast('Question submitted to product specialists');
    loadProduct();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-16">

      {/* Breadcrumbs */}
      <nav className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
        <Link href="/" className="hover:text-slate-900">Home</Link>
        <span>/</span>
        <Link href="/products" className="hover:text-slate-900">Products</Link>
        {product.categories?.[0] && (
          <>
            <span>/</span>
            <Link href={`/categories/${product.categories[0].slug}`} className="hover:text-slate-900">
              {product.categories[0].name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-slate-900 font-medium">{product.name}</span>
      </nav>

      {/* Main Product Section */}
      <div className="grid lg:grid-cols-12 gap-10">
        {/* Gallery */}
        <div className="lg:col-span-6 min-w-0 space-y-4">
          <div
            onClick={() => setZoomed(!zoomed)}
            className="relative aspect-[4/5] rounded-3xl overflow-hidden border border-stone-200 bg-white cursor-zoom-in"
          >
            <img
              src={activeImage || product.primaryImage}
              alt={product.name}
              className={`w-full h-full object-cover transition-transform duration-300 ${
                zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
              }`}
            />
            <span className="absolute bottom-3 right-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-700 shadow">
              {zoomed ? 'Click to reset zoom' : 'Click to zoom'}
            </span>
          </div>
          {product.images?.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img: any) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImage(img.url)}
                  className={`w-20 shrink-0 aspect-square rounded-xl overflow-hidden border-2 ${
                    activeImage === img.url ? 'border-slate-900' : 'border-stone-200'
                  }`}
                >
                  <img src={img.url} alt={img.altText || product.name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info & Purchase Panel */}
        <div className="lg:col-span-6 min-w-0 space-y-6">
          <div>
            {product.brand && (
              <Link
                href={`/brands/${product.brand.slug}`}
                className="text-xs font-semibold uppercase tracking-widest text-amber-700 hover:underline"
              >
                {product.brand.name}
              </Link>
            )}
            <h1 className="mt-1 font-editorial text-3xl sm:text-4xl font-bold text-slate-900">
              {product.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                {product.ratingAvg > 0 ? product.ratingAvg.toFixed(1) : 'New Release'}
              </span>
              <span>({product.reviewCount} reviews)</span>
              <span>•</span>
              <span className="font-mono text-xs">SKU: {activeVariant?.sku || product.sku}</span>
            </div>
          </div>

          <div className="rounded-2xl bg-stone-50 border border-stone-200 p-5">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold text-slate-900 tabular-nums">
                {formatMoney(displayPrice, product.currencyCode)}
              </span>
              {displayMrp > displayPrice && (
                <>
                  <span className="text-base text-slate-400 line-through tabular-nums">
                    {formatMoney(displayMrp, product.currencyCode)}
                  </span>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                    Save {product.discountPercent}%
                  </span>
                </>
              )}
              {product.priceSource && product.priceSource !== 'BASE_CONVERTED' && (
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-900">
                  {product.priceListName || 'Regional Price'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {product.taxMode === 'TAX_INCLUSIVE'
                ? `Price includes regional tax (${product.taxRatePct}% GST/VAT).`
                : `Estimated regional tax (${product.taxRatePct}%) calculated at prepaid checkout.`}
            </p>
          </div>

          <p className="text-slate-700 leading-relaxed">{product.shortDescription}</p>

          {/* Variants with Structured Attributes (Color, Size, Material, Capacity) */}
          {product.variants?.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Select Edition / Variant
              </p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v: any) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`rounded-xl border px-4 py-2 text-sm font-medium transition-colors text-left ${
                      selectedVariantId === v.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-stone-300 bg-white text-slate-800 hover:border-slate-500'
                    }`}
                  >
                    <span>{v.title}</span>
                    {v.attributes && Object.keys(v.attributes).length > 0 && (
                      <span className={`block text-[10px] ${selectedVariantId === v.id ? 'text-stone-300' : 'text-slate-500'}`}>
                        {Object.entries(v.attributes).filter(([, val]) => Boolean(val)).map(([k, val]) => `${k}: ${val}`).join(' • ')}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity + Add to Bag */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 pt-2">
            <div className="flex items-center rounded-xl border border-stone-300 bg-white">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-3.5 py-3 text-sm font-bold"
              >
                -
              </button>
              <span className="px-3 text-sm font-semibold tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                className="px-3.5 py-3 text-sm font-bold"
              >
                +
              </button>
            </div>
            <button
              type="button"
              disabled={!product.inStock || addingToBag}
              onClick={handleAddToBagClick}
              className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-3.5 px-6 text-sm font-semibold text-white disabled:opacity-40 transition-all duration-300 active:scale-95 ${
                addedToBag
                  ? 'bg-emerald-600 scale-[1.02] shadow-lg'
                  : 'bg-slate-900 hover:bg-amber-700 hover:-translate-y-0.5 shadow-sm'
              }`}
            >
              {addingToBag ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : addedToBag ? (
                <Check className="h-4 w-4 animate-bounce" />
              ) : (
                <ShoppingBag className="h-4 w-4" />
              )}
              <span>
                {!product.inStock
                  ? 'Out of Stock'
                  : addingToBag
                    ? 'Adding to Bag...'
                    : addedToBag
                      ? 'Added to Bag!'
                      : 'Add to Bag (Prepaid Checkout)'}
              </span>
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!customer) return showToast('Sign in to save wishlist items');
                await apiRequest('/me/wishlist', {
                  method: 'POST',
                  body: JSON.stringify({ productId: product.id }),
                });
                showToast('Added to Wishlist');
              }}
              className="rounded-xl border border-stone-300 p-3.5 hover:bg-stone-50"
              title="Save to Wishlist"
            >
              <Heart className="h-5 w-5" />
            </button>
          </div>

          {/* Delivery & PIN Check */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Truck className="h-4 w-4 text-amber-700" />
              <span>Check Shipping & Delivery Estimate ({country})</span>
            </div>
            <form onSubmit={checkPin} className="flex gap-2">
              <input
                type="text"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder={country === 'IN' ? 'Enter 6-digit PIN (e.g. 560001)' : 'Enter Postal / ZIP Code'}
                className="flex-1 min-w-0 rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <button className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
                Check
              </button>
            </form>
            {serviceability && (
              <p className={`text-xs ${serviceability.serviceable ? 'text-emerald-700' : 'text-rose-600'}`}>
                {serviceability.serviceable
                  ? `Serviceable via ${serviceability.carriers.join(', ')} • Est. ${serviceability.estimatedDays} (100% Prepaid Insured)`
                  : serviceability.message}
              </p>
            )}
          </div>

          {/* Assurances */}
          <div className="grid sm:grid-cols-3 gap-3 text-xs text-slate-700">
            <div className="rounded-xl border border-stone-200 bg-white p-3 flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>Prepaid Only: UPI, Cards, NetBanking, PayPal & Wallets</span>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-3 flex items-start gap-2">
              <Award className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{product.warrantyText || 'Official Brand Warranty'}</span>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-3 flex items-start gap-2">
              <RotateCcw className="h-4 w-4 text-slate-700 shrink-0 mt-0.5" />
              <span>{product.returnWindowDays}-Day Return Policy</span>
            </div>
          </div>
        </div>
      </div>

      {/* Product Videos */}
      {product.videos?.length > 0 && (
        <section className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="font-editorial text-2xl font-bold text-slate-900">Product Videos</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {product.videos.map((v: any) => (
              <div key={v.id} className="rounded-xl border border-stone-200 overflow-hidden bg-slate-950">
                <video
                  controls
                  preload="metadata"
                  poster={v.thumbnailUrl || undefined}
                  className="w-full aspect-video object-cover"
                >
                  <source src={v.url} />
                </video>
                {v.title && <p className="px-3 py-2 text-xs font-semibold text-white">{v.title}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bundle Components if Bundle */}
      {product.bundleComponents?.length > 0 && (
        <section className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-2xl font-bold">Included in This Bundle</h2>
              <p className="text-xs text-slate-500">Real-time inventory validated across all bundle components.</p>
            </div>
            {product.bundleSavingsAmount > 0 && (
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                Bundle Savings: {formatMoney(product.bundleSavingsAmount, product.currencyCode)} ({product.bundleSavingsPercent}% off vs individual items {formatMoney(product.bundleRegularTotal, product.currencyCode)})
              </span>
            )}
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {product.bundleComponents.map((bc: any) => (
              <Link
                key={bc.id}
                href={`/products/${bc.slug}`}
                className="flex items-center gap-3 rounded-xl border border-stone-200 p-3 hover:border-amber-600"
              >
                <img src={bc.imageUrl} alt={bc.name} className="h-16 w-16 rounded-lg object-cover" />
                <div>
                  <p className="font-semibold text-sm text-slate-900">{bc.name}</p>
                  <p className="text-xs text-slate-500">Qty: {bc.quantity} • Component Value: {formatMoney(bc.price, product.currencyCode)}</p>
                  <p className={`text-[11px] font-semibold ${bc.availableStock >= bc.quantity ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {bc.availableStock >= bc.quantity ? `${bc.availableStock} units available` : 'Insufficient component stock'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Description, Structured Attribute Groups & Technical Specifications */}
      <div className="grid lg:grid-cols-12 gap-8 border-t border-stone-200 pt-10">
        <div className="lg:col-span-7 min-w-0 space-y-4">
          <h2 className="font-editorial text-2xl font-bold text-slate-900">
            Product Overview
          </h2>
          <p className="text-slate-700 leading-relaxed whitespace-pre-line">
            {product.description}
          </p>
          {product.attributes?.length > 0 && (
            <div className="pt-2 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Product Attributes</h3>
              <div className="flex flex-wrap gap-2">
                {product.attributes.map((a: any, idx: number) => (
                  <span key={`${a.groupCode}-${a.value}-${idx}`} className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-slate-800">
                    {a.swatchHex && <span className="h-3 w-3 rounded-full border border-stone-300" style={{ backgroundColor: a.swatchHex }} />}
                    <span className="text-slate-500">{a.groupName}:</span>
                    <strong>{a.label}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="lg:col-span-5 min-w-0">
          <h2 className="font-editorial text-2xl font-bold text-slate-900 mb-4">
            Technical Specifications
          </h2>
          <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
            {Object.keys(product.specifications || {}).length === 0 ? (
              <p className="px-4 py-3 text-sm text-slate-500">Standard manufacturer specifications verified at dispatch.</p>
            ) : (
              Object.entries(product.specifications || {}).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 px-4 py-3 text-sm">
                  <span className="font-medium text-slate-500">{k}</span>
                  <span className="font-semibold text-slate-900 text-right">{String(v)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Reviews & Q&A */}
      <div className="grid lg:grid-cols-2 gap-10 border-t border-stone-200 pt-10">
        <div className="min-w-0 space-y-6">
          <h2 className="font-editorial text-2xl font-bold text-slate-900">
            Customer Reviews ({product.reviews?.length || 0})
          </h2>
          {product.reviews?.length === 0 ? (
            <p className="text-sm text-slate-500">No verified reviews yet. Be the first buyer to review this product.</p>
          ) : (
            <div className="space-y-4">
              {product.reviews.map((r: any) => (
                <div key={r.id} className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2.5 animate-fade-up">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-slate-900">{r.title}</span>
                    <span className="text-xs font-semibold text-amber-600">{r.rating} ★</span>
                  </div>
                  <p className="text-sm text-slate-700">{r.body}</p>
                  {Array.isArray(r.media) && r.media.length > 0 && (
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      {r.media.map((m: any) =>
                        m.type === 'VIDEO' ? (
                          <video
                            key={m.id || m.url}
                            src={m.url}
                            controls
                            playsInline
                            preload="metadata"
                            className="h-32 w-full sm:w-52 rounded-xl border border-stone-200 bg-slate-950 object-cover"
                          />
                        ) : (
                          <button
                            key={m.id || m.url}
                            type="button"
                            onClick={() => setLightboxUrl(m.url)}
                            className="h-20 w-20 sm:h-24 sm:w-24 rounded-xl overflow-hidden border border-stone-200 hover:scale-105 transition-transform"
                          >
                            <img
                              src={m.url}
                              alt={r.title}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ),
                      )}
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{r.authorName}</span>
                    {r.isVerified && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verified Buyer
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleReviewSubmit} className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
            <div>
              <h3 className="font-semibold text-sm text-slate-900">Write a Review</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Share photos &amp; videos. You can post multiple reviews or updates anytime.
              </p>
            </div>
            <select
              value={reviewRating}
              onChange={(e) => setReviewRating(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            >
              <option value={5}>5 Stars — Exceptional</option>
              <option value={4}>4 Stars — Very Good</option>
              <option value={3}>3 Stars — Satisfactory</option>
              <option value={2}>2 Stars — Needs Work</option>
              <option value={1}>1 Star — Poor</option>
            </select>
            <input
              type="text"
              required
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="Review headline"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={3}
              value={reviewBody}
              onChange={(e) => setReviewBody(e.target.value)}
              placeholder="Share your experience..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />

            {/* Multi Photo & Video Upload */}
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/70 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <Camera className="h-4 w-4 text-[#9f2089]" />
                  <Video className="h-4 w-4 text-[#9f2089]" />
                  <span>Add Photos &amp; Videos ({reviewMedia.length}/8)</span>
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-stone-100 cursor-pointer transition-colors">
                  {uploadingMedia ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>{uploadingMedia ? 'Uploading...' : 'Choose Files'}</span>
                  <input
                    type="file"
                    multiple
                    disabled={uploadingMedia || reviewMedia.length >= 8}
                    accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                    onChange={(e) => {
                      void handleReviewMediaFiles(e.target.files);
                      e.currentTarget.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
              {reviewMediaErr && (
                <p className="text-xs text-rose-600">{reviewMediaErr}</p>
              )}
              {reviewMedia.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {reviewMedia.map((m, idx) => (
                    <div key={`${m.url}-${idx}`} className="relative group">
                      {m.type === 'VIDEO' ? (
                        <video
                          src={m.url}
                          muted
                          playsInline
                          className="h-16 w-24 rounded-lg border border-stone-200 bg-slate-900 object-cover"
                        />
                      ) : (
                        <img
                          src={m.url}
                          alt="Uploaded review attachment"
                          className="h-16 w-16 rounded-lg border border-stone-200 object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setReviewMedia((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove attachment"
                        className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-slate-900 text-white flex items-center justify-center shadow"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              disabled={uploadingMedia}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-[#9f2089] transition-colors disabled:opacity-50"
            >
              Submit Review
            </button>
          </form>
        </div>

        {/* Questions & Answers */}
        <div className="min-w-0 space-y-6">
          <h2 className="font-editorial text-2xl font-bold text-slate-900">
            Questions & Answers
          </h2>
          {product.questions?.length === 0 ? (
            <p className="text-sm text-slate-500">Have a technical or compatibility question? Ask below.</p>
          ) : (
            <div className="space-y-3">
              {product.questions.map((q: any) => (
                <div key={q.id} className="rounded-2xl border border-stone-200 bg-white p-4 space-y-1.5">
                  <p className="font-semibold text-sm text-slate-900">Q: {q.question}</p>
                  <p className="text-sm text-slate-600">
                    {q.answer ? `A: ${q.answer}` : 'Awaiting specialist response.'}
                  </p>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={handleQuestionSubmit} className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
            <h3 className="font-semibold text-sm text-slate-900">Ask a Question</h3>
            <input
              type="text"
              required
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Ask about warranty, dimensions, compatibility..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <button className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
              Submit Question
            </button>
          </form>
        </div>
      </div>

      {/* Related Products */}
      {product.relatedProducts?.length > 0 && (
        <section className="border-t border-stone-200 pt-10">
          <h2 className="font-editorial text-2xl font-bold text-slate-900 mb-6">
            Related & Frequently Bought Together
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {product.relatedProducts.map((rp: any) => (
              <ProductCard key={rp.id} product={rp} />
            ))}
          </div>
        </section>
      )}

      {/* Lightbox for Customer Review Photos */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-up"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl w-full animate-scale-in"
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="Close preview"
              className="absolute -top-10 right-0 rounded-full bg-white/90 p-2 text-slate-900 shadow"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxUrl}
              alt="Customer review photo"
              className="w-full max-h-[82vh] object-contain rounded-2xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
