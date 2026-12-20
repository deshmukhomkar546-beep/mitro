import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronDown,
  Heart,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Ruler,
  Star,
  X,
  ZoomIn,
} from 'lucide-react';
import { formatInr, type ProductRecord, type ReviewRecord } from '../shared/types.ts';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { trackEvent } from '../lib/analytics.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ProductVisual } from '../components/ProductVisual.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { EmptyState, ErrorBanner } from '../components/UI.tsx';

interface ProductResponse {
  product: ProductRecord;
  reviews: ReviewRecord[];
  related: ProductRecord[];
}

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user, wishlistIds, toggleWishlist, addToCart, pushToast } = useStore();

  const [data, setData] = useState<ProductResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [galleryView, setGalleryView] = useState<'main' | 'detail'>('main');
  const [zoomed, setZoomed] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [adding, setAdding] = useState(false);

  const [openAccordion, setOpenAccordion] = useState<'desc' | 'fabric' | 'fit'>('desc');

  // PIN code checker
  const [pin, setPin] = useState('');
  const [pinResult, setPinResult] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  // Review form
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadProduct = async () => {
    if (!slug) return;
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const res = await apiRequest<ProductResponse>(`/api/products/${encodeURIComponent(slug)}`);
      setData(res);
      setSelectedColor(res.product.colors[0]?.name ?? '');
      setSelectedSize(res.product.sizes[0] ?? '');
      setGalleryView('main');
      setQuantity(1);
      trackEvent('product_viewed', { productId: res.product.id, category: res.product.categorySlug });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load product details.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProduct();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid animate-pulse gap-10 lg:grid-cols-12">
          <div className="aspect-[3/4] bg-[#E8E1D7] lg:col-span-7" />
          <div className="space-y-4 lg:col-span-5">
            <div className="h-4 w-24 bg-[#E8E1D7]" />
            <div className="h-10 w-3/4 bg-[#E8E1D7]" />
            <div className="h-6 w-28 bg-[#E8E1D7]" />
            <div className="h-24 w-full bg-[#E8E1D7]" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#B4533A]">Product not found</p>
        <h1 className="mt-3 font-serif text-4xl font-medium text-[#1C1C1C]">
          We couldn&apos;t find that garment
        </h1>
        <p className="mt-3 text-sm text-[#6B645C]">
          {error ?? 'It may have sold out or moved to a seasonal archive.'}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/women" className="rounded-[2px] bg-[#1C1C1C] px-6 py-2.5 text-xs uppercase tracking-[0.14em] text-white">
            Shop Women
          </Link>
          <Link to="/men" className="rounded-[2px] border border-[#E4DDD3] bg-white px-6 py-2.5 text-xs uppercase tracking-[0.14em] text-[#1C1C1C]">
            Shop Men
          </Link>
        </div>
      </div>
    );
  }

  const { product, reviews, related } = data;
  const activeColor = product.colors.find((c) => c.name === selectedColor) ?? product.colors[0];
  const variantKey = `${selectedColor}::${selectedSize}`;
  const variantStock =
    product.stockByVariant && variantKey in product.stockByVariant
      ? product.stockByVariant[variantKey]
      : product.totalStock > 0
        ? 4
        : 0;
  const isSaved = wishlistIds.includes(product.id);

  const handleAddToCart = async () => {
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/product/${product.slug}`)}`);
      return;
    }
    setAdding(true);
    try {
      await addToCart({
        productId: product.id,
        size: selectedSize,
        color: selectedColor,
        quantity,
        productName: product.name,
        priceInr: product.priceInr,
      });
    } finally {
      setAdding(false);
    }
  };

  const handlePinCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinResult(null);
    setCheckingPin(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/pincode/${encodeURIComponent(pin.trim())}`);
      setPinResult(res.message);
    } catch (err) {
      setPinError(err instanceof ApiClientError ? err.message : 'Enter a valid 6-digit Indian PIN code.');
    } finally {
      setCheckingPin(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/product/${product.slug}`)}`);
      return;
    }
    setSubmittingReview(true);
    try {
      await apiRequest(`/api/products/${encodeURIComponent(product.slug)}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: reviewRating,
          title: reviewTitle.trim(),
          body: reviewBody.trim(),
        }),
      });
      pushToast('Thank you for sharing your review.', 'success');
      setReviewTitle('');
      setReviewBody('');
      await loadProduct();
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Unable to submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-[#6B645C]">
        <Link to="/" className="hover:text-[#1C1C1C]">Home</Link>
        <span>/</span>
        <Link to={`/${product.categorySlug}`} className="capitalize hover:text-[#1C1C1C]">
          {product.categorySlug}
        </Link>
        <span>/</span>
        <span className="truncate text-[#1C1C1C]">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-12">
        {/* Gallery */}
        <div className="lg:col-span-7">
          <div className="group relative aspect-[3/4] overflow-hidden rounded-[4px] border border-[#B8935A]/50 bg-white p-2 shadow-md">
            <button
              type="button"
              onClick={() => setZoomed(true)}
              aria-label="Zoom product image"
              className="block h-full w-full cursor-zoom-in overflow-hidden rounded-[2px] text-left"
            >
              <ProductVisual
                name={product.name}
                silhouette={product.silhouette}
                colorHex={activeColor?.hex ?? '#3E4A3D'}
                colorName={activeColor?.name ?? 'Natural'}
                primaryImage={product.primaryImage}
                alt={`${product.name} in ${activeColor?.name ?? ''}, ${galleryView === 'main' ? 'front view' : 'alternate editorial view'}`}
                secondaryView={galleryView === 'detail'}
                className="h-full w-full"
              />
            </button>
            <span className="pointer-events-none absolute bottom-5 right-5 flex h-9 w-9 items-center justify-center rounded-full border border-[#E3D9CB] bg-[#FAF6F0]/95 text-[#1A1816]">
              <ZoomIn className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-xs">
            <button
              type="button"
              onClick={() => setGalleryView('main')}
              className={`aspect-[3/4] overflow-hidden rounded-[3px] border p-1 bg-white ${galleryView === 'main' ? 'border-[#8E6E3B]' : 'border-[#E3D9CB]'}`}
            >
              <ProductVisual
                name={product.name}
                silhouette={product.silhouette}
                colorHex={activeColor?.hex ?? '#3E4A3D'}
                colorName={activeColor?.name ?? 'Natural'}
                primaryImage={product.primaryImage}
                alt={`${product.name} front thumbnail`}
                className="h-full w-full rounded-[2px]"
              />
            </button>
            <button
              type="button"
              onClick={() => setGalleryView('detail')}
              className={`aspect-[3/4] overflow-hidden rounded-[3px] border p-1 bg-white ${galleryView === 'detail' ? 'border-[#8E6E3B]' : 'border-[#E3D9CB]'}`}
            >
              <ProductVisual
                name={product.name}
                silhouette={product.silhouette}
                colorHex={activeColor?.hex ?? '#3E4A3D'}
                colorName={activeColor?.name ?? 'Natural'}
                primaryImage={product.primaryImage}
                alt={`${product.name} editorial detail thumbnail`}
                secondaryView
                className="h-full w-full rounded-[2px]"
              />
            </button>
          </div>
        </div>

        {/* Sticky Purchase Module */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-28">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#6B645C]">
              {product.brand} · {product.subcategory}
            </p>
            <h1 className="mt-2 font-serif text-4xl font-medium leading-tight text-[#1C1C1C]">
              {product.name}
            </h1>

            <div className="mt-3 flex items-baseline gap-3 tabular-nums">
              <span className="text-xl font-medium text-[#1C1C1C]">{formatInr(product.priceInr)}</span>
              {product.compareAtInr && product.compareAtInr > product.priceInr && (
                <span className="text-sm text-[#6B645C] line-through">
                  {formatInr(product.compareAtInr)}
                </span>
              )}
              <span className="text-xs text-[#6B645C]">Inclusive of all taxes</span>
            </div>

            {product.reviewCount > 0 && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-[#6B645C]">
                <Star className="h-3.5 w-3.5 fill-[#B4533A] text-[#B4533A]" />
                <span className="font-medium tabular-nums text-[#1C1C1C]">{product.ratingAvg.toFixed(1)}</span>
                <span>({product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'})</span>
              </div>
            )}

            <p className="mt-5 text-sm leading-relaxed text-[#6B645C]">
              {product.shortDescription}
            </p>

            {/* Color selector */}
            <div className="mt-7">
              <div className="flex items-center justify-between text-xs">
                <span className="uppercase tracking-[0.12em] text-[#6B645C]">Color</span>
                <span className="font-medium text-[#1C1C1C]">{selectedColor}</span>
              </div>
              <div className="mt-2.5 flex items-center gap-2.5">
                {product.colors.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setSelectedColor(c.name)}
                    aria-label={`Select color ${c.name}`}
                    className={`h-8 w-8 rounded-full border p-[2px] transition-colors ${
                      c.name === selectedColor ? 'border-[#1C1C1C]' : 'border-[#E4DDD3] hover:border-[#6B645C]'
                    }`}
                  >
                    <span className="block h-full w-full rounded-full" style={{ backgroundColor: c.hex }} />
                  </button>
                ))}
              </div>
            </div>

            {/* Size selector */}
            <div className="mt-6">
              <div className="flex items-center justify-between text-xs">
                <span className="uppercase tracking-[0.12em] text-[#6B645C]">Size</span>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="inline-flex items-center gap-1 text-[#1C1C1C] underline underline-offset-4 hover:text-[#B4533A]"
                >
                  <Ruler className="h-3.5 w-3.5" />
                  Size guide
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedSize(s)}
                    className={`min-h-[44px] min-w-[52px] rounded-[2px] border px-3.5 text-xs font-medium transition-colors ${
                      s === selectedSize
                        ? 'border-[#1C1C1C] bg-[#1C1C1C] text-white'
                        : 'border-[#E4DDD3] bg-white text-[#1C1C1C] hover:border-[#1C1C1C]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <p className={`mt-2 text-xs ${variantStock <= 0 ? 'text-[#B03A2E]' : variantStock <= 3 ? 'text-[#B4533A]' : 'text-[#4F7A5A]'}`}>
                {variantStock <= 0
                  ? 'Sold out in this size and color.'
                  : variantStock <= 3
                    ? `Low stock — only ${variantStock} left in size ${selectedSize}.`
                    : 'In stock and ready to ship.'}
              </p>
            </div>

            {/* Quantity + Actions */}
            <div className="mt-6 flex items-center gap-3">
              <div className="inline-flex h-12 items-center rounded-[2px] border border-[#E4DDD3] bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-full w-10 items-center justify-center text-[#1C1C1C]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-medium tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, variantStock), 10, q + 1))}
                  aria-label="Increase quantity"
                  className="flex h-full w-10 items-center justify-center text-[#1C1C1C]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={adding || variantStock <= 0}
                onClick={handleAddToCart}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[2px] bg-[#B4533A] px-6 text-xs font-medium uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#96422C] disabled:opacity-50"
              >
                {adding && <Loader2 className="h-4 w-4 animate-spin" />}
                {variantStock <= 0 ? 'Sold out' : 'Add to bag'}
              </button>

              <button
                type="button"
                onClick={() => void toggleWishlist(product.id, product.name)}
                aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[2px] border border-[#E4DDD3] bg-white text-[#1C1C1C] transition-colors hover:border-[#1C1C1C]"
              >
                <Heart className={`h-4 w-4 ${isSaved ? 'fill-[#B4533A] text-[#B4533A]' : ''}`} />
              </button>
            </div>

            {/* PIN code delivery checker */}
            <div className="mt-7 rounded-[2px] border border-[#E4DDD3] bg-white p-4">
              <form onSubmit={handlePinCheck} className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[#6B645C]" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit PIN code"
                  className="flex-1 bg-transparent text-sm text-[#1C1C1C] placeholder:text-[#6B645C] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={checkingPin || pin.length !== 6}
                  className="text-xs font-medium uppercase tracking-[0.12em] text-[#3E4A3D] disabled:opacity-40"
                >
                  {checkingPin ? 'Checking' : 'Check'}
                </button>
              </form>
              {pinResult && <p className="mt-2.5 text-xs text-[#4F7A5A]">{pinResult}</p>}
              {pinError && <p className="mt-2.5 text-xs text-[#B03A2E]">{pinError}</p>}
            </div>

            {/* Accordions */}
            <div className="mt-7 divide-y divide-[#E4DDD3] border-y border-[#E4DDD3]">
              {(
                [
                  { id: 'desc', title: 'Description', body: product.description },
                  { id: 'fabric', title: 'Fabric & Care', body: product.fabricCare },
                  { id: 'fit', title: 'Fit & Sizing', body: product.fitNotes },
                ] as const
              ).map((sec) => (
                <div key={sec.id}>
                  <button
                    type="button"
                    onClick={() => setOpenAccordion(openAccordion === sec.id ? 'desc' : sec.id)}
                    className="flex w-full items-center justify-between py-4 text-left text-xs font-medium uppercase tracking-[0.14em] text-[#1C1C1C]"
                  >
                    {sec.title}
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${openAccordion === sec.id ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {openAccordion === sec.id && (
                    <p className="pb-4 text-sm leading-relaxed text-[#6B645C]">{sec.body}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-20 border-t border-[#E4DDD3] pt-14">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#6B645C]">Customer notes</p>
            <h2 className="mt-1 font-serif text-3xl font-medium text-[#1C1C1C]">Reviews</h2>

            <form onSubmit={handleReviewSubmit} className="mt-6 space-y-4 rounded-[2px] border border-[#E4DDD3] bg-white p-6">
              <h3 className="text-sm font-medium text-[#1C1C1C]">Write a review</h3>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setReviewRating(v)}
                    aria-label={`${v} stars`}
                    className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-[#E4DDD3]"
                  >
                    <Star className={`h-4 w-4 ${v <= reviewRating ? 'fill-[#B4533A] text-[#B4533A]' : 'text-[#6B645C]'}`} />
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                placeholder="Headline (e.g. True to size & breathable)"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                className="w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
              />
              <textarea
                rows={3}
                required
                placeholder="How does it fit and feel after wearing?"
                value={reviewBody}
                onChange={(e) => setReviewBody(e.target.value)}
                className="w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="inline-flex h-10 items-center gap-2 rounded-[2px] bg-[#1C1C1C] px-5 text-xs font-medium uppercase tracking-[0.12em] text-white hover:bg-[#3E4A3D] disabled:opacity-60"
              >
                {submittingReview && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {user ? 'Post review' : 'Sign in to review'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7">
            {reviews.length === 0 ? (
              <EmptyState
                icon={<Star className="h-5 w-5" />}
                title="No reviews yet"
                description="Be the first to share notes on fit, fabric, and wear."
              />
            ) : (
              <div className="divide-y divide-[#E4DDD3]">
                {reviews.map((rev) => (
                  <article key={rev.id} className="py-6 first:pt-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${i < rev.rating ? 'fill-[#B4533A] text-[#B4533A]' : 'text-[#E4DDD3]'}`}
                          />
                        ))}
                      </div>
                      <span className="text-xs text-[#6B645C]">
                        {new Date(rev.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-medium text-[#1C1C1C]">{rev.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#6B645C]">{rev.body}</p>
                    <p className="mt-2 text-xs text-[#6B645C]">
                      {rev.authorName}
                      {rev.verifiedPurchase && ' · Verified purchase'}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Related products */}
      {related.length > 0 && (
        <section className="mt-20 border-t border-[#E4DDD3] pt-14">
          <h2 className="font-serif text-3xl font-medium text-[#1C1C1C]">You may also like</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile sticky Add-to-Bag bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-between gap-3 border-t border-[#E4DDD3] bg-white px-4 py-3 shadow-lg lg:hidden">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-[#1C1C1C]">{product.name}</p>
          <p className="text-xs tabular-nums text-[#6B645C]">
            {formatInr(product.priceInr)} · Size {selectedSize}
          </p>
        </div>
        <button
          type="button"
          disabled={adding || variantStock <= 0}
          onClick={handleAddToCart}
          className="h-11 shrink-0 rounded-[2px] bg-[#B4533A] px-6 text-xs font-medium uppercase tracking-[0.14em] text-white disabled:opacity-50"
        >
          {variantStock <= 0 ? 'Sold out' : 'Add to bag'}
        </button>
      </div>

      {/* Image zoom modal */}
      {zoomed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1C1C]/85 p-6" onClick={() => setZoomed(false)}>
          <button
            type="button"
            aria-label="Close zoom"
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center bg-white text-[#1C1C1C]"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="max-h-[90vh] max-w-2xl overflow-hidden bg-[#F1ECE5]">
            <ProductVisual
              name={product.name}
              silhouette={product.silhouette}
              colorHex={activeColor?.hex ?? '#3E4A3D'}
              colorName={activeColor?.name ?? 'Natural'}
              primaryImage={selectedColor === product.colors[0]?.name && galleryView === 'main' ? product.primaryImage : null}
              alt={product.imageAlt}
              secondaryView={galleryView === 'detail'}
              className="h-[80vh] w-auto"
            />
          </div>
        </div>
      )}

      {/* Size guide modal */}
      {sizeGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Size guide">
          <div className="absolute inset-0 bg-[#1C1C1C]/45" onClick={() => setSizeGuideOpen(false)} />
          <div className="relative w-full max-w-lg rounded-[4px] border border-[#E4DDD3] bg-[#F7F3EE] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E4DDD3] pb-3">
              <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">Size Guide (inches)</h2>
              <button type="button" onClick={() => setSizeGuideOpen(false)} aria-label="Close size guide">
                <X className="h-5 w-5" />
              </button>
            </div>
            <table className="mt-4 w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#E4DDD3] text-[#6B645C]">
                  <th className="py-2">Size</th>
                  <th className="py-2">Chest</th>
                  <th className="py-2">Waist</th>
                  <th className="py-2">Shoulder</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DDD3]/70">
                {[
                  ['XS', '34–36', '26–28', '16.5'],
                  ['S', '36–38', '28–30', '17.2'],
                  ['M', '38–40', '30–32', '18.0'],
                  ['L', '40–42', '32–34', '18.8'],
                  ['XL', '42–44', '34–36', '19.5'],
                ].map(([sz, c, w, sh]) => (
                  <tr key={sz}>
                    <td className="py-2.5 font-medium text-[#1C1C1C]">{sz}</td>
                    <td className="py-2.5 text-[#6B645C]">{c}</td>
                    <td className="py-2.5 text-[#6B645C]">{w}</td>
                    <td className="py-2.5 text-[#6B645C]">{sh}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-xs text-[#6B645C]">
              Between sizes? Our linen pieces are pre-washed for a relaxed drape; choose the smaller size for a closer tailored line.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
