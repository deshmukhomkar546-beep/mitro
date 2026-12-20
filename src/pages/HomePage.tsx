import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import type { ProductRecord } from '../shared/types.ts';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { ErrorBanner, ProductGridSkeleton } from '../components/UI.tsx';
import { useStore } from '../context/StoreContext.tsx';

const HERO_IMG = '/src/assets/images/hero_editorial_campaign_1797752894125.jpg';
const MEN_IMG = '/src/assets/images/category_men_linen_1797752894124.jpg';
const MEN_KURTA_IMG = '/src/assets/images/mens_khadi_kurta_editorial_1797755687885.jpg';
const WOMEN_IMG = '/src/assets/images/category_women_dress_1797752894589.jpg';
const WOMEN_BLAZER_IMG = '/src/assets/images/womens_blazer_trouser_editorial_1797755688454.jpg';
const WOMEN_CHANDERI_IMG = '/src/assets/images/womens_chanderi_ethnic_editorial_1797755690152.jpg';
const KIDS_IMG = '/src/assets/images/kids_linen_festive_editorial_1797755691063.jpg';
const ACC_IMG = '/src/assets/images/category_accessories_leather_1797752896698.jpg';
const ACC_FLATLAY_IMG = '/src/assets/images/accessories_curated_flatlay_1797755690754.jpg';
const ATELIER_IMG = '/src/assets/images/editorial_craft_atelier_1797752895493.jpg';

function SectionHeading({
  eyebrow,
  title,
  italicAccent,
  actionTo,
  actionLabel,
  controls,
}: {
  eyebrow: string;
  title: string;
  italicAccent?: string;
  actionTo?: string;
  actionLabel?: string;
  controls?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#B8935A]/35 pb-5">
      <div>
        <p className="text-[11px] uppercase tracking-[0.2em] text-[#8E6E3B]">
          ◆ {eyebrow}
        </p>
        <h2 className="mt-1.5 font-serif text-3xl font-medium text-[#1A1816] sm:text-4xl lg:text-[42px]">
          {title} {italicAccent && <em className="font-normal italic text-[#8E6E3B]">{italicAccent}</em>}
        </h2>
      </div>
      <div className="flex items-center gap-4">
        {actionTo && actionLabel && (
          <Link
            to={actionTo}
            className="underline-slide text-xs font-medium uppercase tracking-[0.16em] text-[#1A1816]"
          >
            {actionLabel}
          </Link>
        )}
        {controls}
      </div>
    </div>
  );
}

function ProductCarousel({
  title,
  italicAccent,
  eyebrow,
  viewAllTo,
  products,
}: {
  title: string;
  italicAccent?: string;
  eyebrow: string;
  viewAllTo: string;
  products: ProductRecord[];
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const nudge = (dir: number) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
      <SectionHeading
        eyebrow={eyebrow}
        title={title}
        italicAccent={italicAccent}
        actionTo={viewAllTo}
        actionLabel="View all"
        controls={
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={() => nudge(-1)}
              aria-label={`Scroll ${title} left`}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#B8935A]/60 bg-white text-[#1A1816] transition-colors hover:bg-[#283328] hover:text-[#DFC8A0]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => nudge(1)}
              aria-label={`Scroll ${title} right`}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#B8935A]/60 bg-white text-[#1A1816] transition-colors hover:bg-[#283328] hover:text-[#DFC8A0]"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        }
      />

      <div
        ref={scrollRef}
        className="no-scrollbar mt-9 flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4"
      >
        {products.map((product) => (
          <div key={product.id} className="w-[74vw] shrink-0 snap-start sm:w-[44vw] md:w-[30vw] lg:w-[286px]">
            <ProductCard product={product} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function HomePage() {
  const { pushToast } = useStore();
  const [newArrivals, setNewArrivals] = useState<ProductRecord[]>([]);
  const [bestSellers, setBestSellers] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterBusy, setNewsletterBusy] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [naRes, bsRes] = await Promise.all([
        apiRequest<{ items: ProductRecord[] }>('/api/products?newArrival=true&limit=8'),
        apiRequest<{ items: ProductRecord[] }>('/api/products?bestSeller=true&limit=8'),
      ]);
      setNewArrivals(naRes.items);
      setBestSellers(bsRes.items);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ message: err.message, requestId: err.requestId });
      } else {
        setError({ message: 'Unable to load the collection right now. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail.trim(), honeypot: '' }),
      });
      pushToast(res.message, 'success');
      setNewsletterEmail('');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Subscription failed.', 'error');
    } finally {
      setNewsletterBusy(false);
    }
  };

  return (
    <div>
      {/* Ornate Double-Framed Editorial Hero */}
      <section className="px-3 pt-4 sm:px-6 sm:pt-6 lg:px-8">
        <div className="relative mx-auto max-w-[1380px] rounded-[4px] border border-[#B8935A]/60 bg-white p-2 shadow-[0_24px_60px_-28px_rgba(26,24,22,0.3)] sm:p-3">
          <div className="relative overflow-hidden rounded-[2px] border border-[#B8935A]/30 bg-[#EFE6DA]">
            <div className="relative min-h-[500px] max-h-[720px] w-full aspect-[4/5] sm:aspect-[16/9] lg:aspect-[21/9]">
              <img
                src={HERO_IMG}
                alt="Two models wearing relaxed ivory, terracotta, and deep olive linen tailoring by mitro in a sunlit courtyard"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1A1816]/75 via-[#1A1816]/25 to-transparent sm:bg-gradient-to-r sm:from-[#1A1816]/70 sm:via-[#1A1816]/25 sm:to-transparent" />

              {/* Decorative brass corner brackets */}
              <span className="pointer-events-none absolute left-5 top-5 hidden h-10 w-10 border-l border-t border-[#DFC8A0]/80 sm:block" />
              <span className="pointer-events-none absolute right-5 top-5 hidden h-10 w-10 border-r border-t border-[#DFC8A0]/80 sm:block" />
              <span className="pointer-events-none absolute bottom-5 right-5 hidden h-10 w-10 border-b border-r border-[#DFC8A0]/80 sm:block" />

              <div className="absolute inset-0 mx-auto flex max-w-7xl flex-col justify-end px-6 pb-12 sm:justify-center sm:px-12 sm:pb-0 lg:px-16">
                <div className="max-w-xl text-[#FAF6F0]">
                  <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-[#DFC8A0]">
                    <span>◆</span> Autumn–Spring Capsule · Handcrafted in India
                  </p>
                  <h1 className="mt-3 font-serif text-5xl font-medium leading-[1.03] text-white sm:text-6xl lg:text-[72px]">
                    Quiet <em className="font-normal italic text-[#F2DEC0]">tailoring</em> for warm days
                  </h1>
                  <p className="mt-5 max-w-md text-sm leading-relaxed text-[#F5ECDF]/90 sm:text-[15px]">
                    European flax linen, hand-spun khadi, and zari-kissed Chanderi woven in relaxed silhouettes made to be treasured.
                  </p>
                  <div className="mt-8 flex flex-wrap items-center gap-3.5">
                    <Link
                      to="/women"
                      className="inline-flex h-12 items-center justify-center rounded-[2px] border border-[#DFC8A0]/60 bg-[#B4533A] px-8 text-xs font-medium uppercase tracking-[0.16em] text-white shadow-md transition-all hover:bg-[#8F3E2A]"
                    >
                      Shop Women
                    </Link>
                    <Link
                      to="/men"
                      className="inline-flex h-12 items-center justify-center rounded-[2px] border border-[#DFC8A0] bg-[#1A1816]/35 px-8 text-xs font-medium uppercase tracking-[0.16em] text-[#FAF6F0] backdrop-blur-[2px] transition-colors hover:bg-[#FAF6F0] hover:text-[#1A1816]"
                    >
                      Shop Men
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ornate Arched Department Showcase */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="text-center">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#8E6E3B]">The House of mitro</p>
          <h2 className="mt-2 font-serif text-4xl font-medium text-[#1A1816] sm:text-5xl">
            Shop by <em className="font-normal italic text-[#8E6E3B]">Department</em>
          </h2>
          <div className="ornament-divider mx-auto mt-4 max-w-xs text-[10px] text-[#B8935A]">◆</div>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-6 lg:grid-cols-4 lg:gap-8">
          {[
            { to: '/women', label: 'Women', sub: 'Dresses · Blazers · Chanderi', img: WOMEN_IMG, alt: "Women's terracotta belted linen midi dress" },
            { to: '/men', label: 'Men', sub: 'Linen · Khadi · Tailoring', img: MEN_IMG, alt: "Men's deep olive European linen overshirt" },
            { to: '/kids', label: 'Kids', sub: 'Ages 2–12 · Organic Cotton', img: KIDS_IMG, alt: 'Children wearing terracotta linen pinafore and sage shirt' },
            { to: '/accessories', label: 'Accessories', sub: 'Leather · Scarves · Eyewear', img: ACC_IMG, alt: 'Cognac leather tote bag, scarf, belt, and sunglasses' },
          ].map((cat) => (
            <Link key={cat.to} to={cat.to} className="group text-center">
              <div className="arch-card-frame relative aspect-[3/4] overflow-hidden border-2 border-[#B8935A]/45 bg-white p-2 transition-all duration-300 group-hover:-translate-y-1.5 group-hover:border-[#B8935A]">
                <div className="relative h-full w-full overflow-hidden rounded-t-[999px] rounded-b-[2px] bg-[#EFE6DA]">
                  <img
                    src={cat.img}
                    alt={cat.alt}
                    className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1A1816]/45 via-transparent to-transparent opacity-60 transition-opacity group-hover:opacity-80" />
                </div>
              </div>
              <h3 className="mt-4 font-serif text-2xl font-medium text-[#1A1816] transition-colors group-hover:text-[#B4533A] sm:text-3xl">
                {cat.label}
              </h3>
              <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-[#8E6E3B]">
                {cat.sub}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {error && (
        <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
          <ErrorBanner message={error.message} requestId={error.requestId} onRetry={loadData} />
        </div>
      )}

      {loading ? (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <ProductGridSkeleton count={4} />
        </section>
      ) : (
        <>
          {newArrivals.length > 0 && (
            <ProductCarousel
              eyebrow="Fresh From the Loom"
              title="New"
              italicAccent="Arrivals"
              viewAllTo="/men?sort=newest"
              products={newArrivals}
            />
          )}

          {/* Ornate Woven-Olive Seasonal Atelier Banner */}
          <section className="my-6 px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl rounded-[4px] border border-[#B8935A] woven-olive-bg p-2 shadow-lg">
              <div className="flex flex-col items-start justify-between gap-6 rounded-[2px] border border-[#DFC8A0]/35 px-6 py-12 sm:flex-row sm:items-center sm:px-12">
                <div className="text-[#FAF6F0]">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#DFC8A0]">
                    ◆ Archive &amp; Seasonal Edit
                  </p>
                  <h2 className="mt-2 font-serif text-3xl font-medium text-white sm:text-4xl">
                    Selected pieces, <em className="italic text-[#DFC8A0]">up to 20% off</em>
                  </h2>
                  <p className="mt-2 text-sm text-[#E3D9CB]">
                    Apply code <span className="border border-[#DFC8A0]/50 px-2 py-0.5 font-mono text-xs text-[#DFC8A0]">WELCOME10</span> for 10% off your first order over ₹1,500.
                  </p>
                </div>
                <Link
                  to="/sale"
                  className="inline-flex h-12 shrink-0 items-center justify-center rounded-[2px] border border-[#DFC8A0] bg-[#B4533A] px-8 text-xs font-medium uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#8F3E2A]"
                >
                  Explore the Sale
                </Link>
              </div>
            </div>
          </section>

          {bestSellers.length > 0 && (
            <ProductCarousel
              eyebrow="Most Treasured"
              title="Best"
              italicAccent="Sellers"
              viewAllTo="/women?sort=popularity"
              products={bestSellers}
            />
          )}
        </>
      )}

      {/* Curated Editorial Lookbook Trio */}
      <section className="woven-cream-bg border-y border-[#E3D9CB] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8E6E3B]">The Lookbook</p>
            <h2 className="mt-2 font-serif text-4xl font-medium text-[#1A1816] sm:text-5xl">
              Festive &amp; <em className="italic text-[#8E6E3B]">Modern</em> Silhouettes
            </h2>
            <div className="ornament-divider mx-auto mt-4 max-w-xs text-[10px] text-[#B8935A]">◆</div>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {[
              {
                to: '/women?subcategory=Ethnic+Wear',
                img: WOMEN_CHANDERI_IMG,
                kicker: 'Chanderi Silk-Cotton',
                title: 'Festive Grace',
                alt: 'Woman wearing ivory and sage Chanderi silk kurta beside carved teak door',
              },
              {
                to: '/men?subcategory=Ethnic+Wear',
                img: MEN_KURTA_IMG,
                kicker: 'Hand-Spun Khadi',
                title: 'Courtyard Tailoring',
                alt: 'Man wearing ivory mandarin-collar khadi kurta under sandstone arch',
              },
              {
                to: '/women?subcategory=Jackets',
                img: WOMEN_BLAZER_IMG,
                kicker: 'European Linen',
                title: 'The Studio Suit',
                alt: 'Woman wearing oatmeal linen blazer and wide-leg terracotta trousers',
              },
            ].map((item) => (
              <Link
                key={item.title}
                to={item.to}
                className="group overflow-hidden rounded-[4px] border border-[#B8935A]/50 bg-white p-2.5 luxury-card-shadow transition-all duration-300 hover:-translate-y-1 hover:border-[#B8935A]"
              >
                <div className="aspect-[3/4] overflow-hidden rounded-[2px]">
                  <img
                    src={item.img}
                    alt={item.alt}
                    className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                  />
                </div>
                <div className="px-2 pb-2 pt-4 text-center">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#8E6E3B]">{item.kicker}</p>
                  <h3 className="mt-1 font-serif text-2xl font-medium text-[#1A1816] group-hover:text-[#B4533A]">
                    {item.title}
                  </h3>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Brand Story / Atelier */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid items-stretch gap-8 lg:grid-cols-12">
          <div className="overflow-hidden rounded-[4px] border border-[#B8935A]/50 bg-white p-2.5 shadow-md lg:col-span-7">
            <img
              src={ATELIER_IMG}
              alt="Handloom organic cotton and linen fabric bolts arranged inside the mitro textile atelier"
              className="h-full w-full rounded-[2px] object-cover"
            />
          </div>
          <div className="flex flex-col justify-center rounded-[4px] border border-[#B8935A]/50 bg-white p-8 shadow-md sm:p-12 lg:col-span-5">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#8E6E3B]">◆ Our Craft</p>
            <h2 className="mt-3 font-serif text-3xl font-medium leading-tight text-[#1A1816] sm:text-4xl">
              Made slowly across Indian <em className="italic text-[#8E6E3B]">looms &amp; ateliers</em>
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#675F56]">
              Every mitro garment begins with breathable natural fiber — European flax linen, hand-spun khadi from Gujarat, Chanderi weaves, and organic cotton jersey from Tamil Nadu. Cut in small seasonal runs with transparent pricing.
            </p>
            <div className="mt-8 grid grid-cols-2 gap-6 border-t border-[#B8935A]/30 pt-6 text-sm">
              <div>
                <p className="font-serif text-3xl font-medium tabular-nums text-[#1A1816]">100%</p>
                <p className="mt-0.5 text-xs text-[#675F56]">Natural &amp; organic fabrics</p>
              </div>
              <div>
                <p className="font-serif text-3xl font-medium tabular-nums text-[#1A1816]">14-day</p>
                <p className="mt-0.5 text-xs text-[#675F56]">Easy returns &amp; exchanges</p>
              </div>
            </div>
            <Link
              to="/about"
              className="mt-8 inline-flex w-fit items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-[#1A1816] underline-slide"
            >
              Read our story
              <ArrowRight className="h-3.5 w-3.5 text-[#8E6E3B]" />
            </Link>
          </div>
        </div>
      </section>

      {/* Decorated Accessories Highlight + Newsletter */}
      <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
        <div className="grid items-stretch overflow-hidden rounded-[4px] border border-[#B8935A]/55 bg-white shadow-md md:grid-cols-12">
          <div className="hidden md:col-span-5 md:block">
            <img
              src={ACC_FLATLAY_IMG}
              alt="Curated olive weekender bag, terracotta fringed scarf, leather cardholder, sunglasses, and cotton cap"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-col justify-center p-8 text-center sm:p-12 md:col-span-7">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8E6E3B]">◆ Dispatches</p>
            <h2 className="mt-2 font-serif text-3xl font-medium text-[#1A1816] sm:text-4xl">
              First look at <em className="italic text-[#8E6E3B]">seasonal</em> capsules
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm text-[#675F56]">
              Quiet notes when new linen drops arrive or archive pieces return. No daily noise.
            </p>
            <form onSubmit={handleSubscribe} className="mx-auto mt-6 flex w-full max-w-md flex-col gap-3 sm:flex-row">
              <input
                type="email"
                required
                aria-label="Email address"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Your email address"
                className="h-11 flex-1 rounded-[2px] border border-[#B8935A]/50 bg-[#FAF6F0] px-4 text-sm text-[#1A1816] placeholder:text-[#675F56]"
              />
              <button
                type="submit"
                disabled={newsletterBusy}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[2px] bg-[#283328] px-7 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF6F0] transition-colors hover:bg-[#B4533A] disabled:opacity-60"
              >
                {newsletterBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Subscribe
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
