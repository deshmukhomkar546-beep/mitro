import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { CATEGORY_LABELS, type ProductRecord } from '../shared/types.ts';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { EmptyState, ErrorBanner, ProductGridSkeleton } from '../components/UI.tsx';

interface Facets {
  brands: string[];
  sizes: string[];
  colors: { name: string; hex: string }[];
  subcategories: string[];
}

interface ProductsResponse {
  items: ProductRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  facets: Facets;
}

export function CatalogPage({ category }: { category: 'men' | 'women' | 'kids' | 'accessories' | 'sale' | 'search' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<ProductsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const q = searchParams.get('q') ?? '';
  const subcategory = searchParams.get('subcategory') ?? '';
  const size = searchParams.get('size') ?? '';
  const color = searchParams.get('color') ?? '';
  const brand = searchParams.get('brand') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';
  const inStock = searchParams.get('inStock') === 'true';
  const sort = searchParams.get('sort') ?? 'popularity';
  const page = Number(searchParams.get('page') ?? '1') || 1;

  const updateFilter = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (!value) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    if (key !== 'page') next.set('page', '1');
    setSearchParams(next);
  };

  const clearAll = () => {
    const next = new URLSearchParams();
    if (category === 'search' && q) next.set('q', q);
    setSearchParams(next);
  };

  const fetchCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (category !== 'search') qs.set('category', category);
      if (q) qs.set('q', q);
      if (subcategory) qs.set('subcategory', subcategory);
      if (size) qs.set('size', size);
      if (color) qs.set('color', color);
      if (brand) qs.set('brand', brand);
      if (maxPrice) qs.set('maxPrice', maxPrice);
      if (inStock) qs.set('inStock', 'true');
      qs.set('sort', sort);
      qs.set('page', String(page));
      qs.set('limit', '12');

      const res = await apiRequest<ProductsResponse>(`/api/products?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? { message: err.message, requestId: err.requestId }
          : { message: 'Could not load products right now. Please retry.' },
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, q, subcategory, size, color, brand, maxPrice, inStock, sort, page]);

  const title =
    category === 'search'
      ? q
        ? `Search: “${q}”`
        : 'Search Collection'
      : category === 'sale'
        ? 'Seasonal Sale'
        : CATEGORY_LABELS[category] ?? category;

  const activeFilterCount = [subcategory, size, color, brand, maxPrice, inStock ? '1' : ''].filter(Boolean).length;

  const filtersMarkup = (
    <div className="space-y-7 text-sm">
      {data && data.facets.subcategories.length > 0 && (
        <div>
          <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B645C]">
            Category
          </h3>
          <div className="mt-3 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => updateFilter('subcategory', null)}
              className={`text-left text-sm transition-colors ${!subcategory ? 'font-medium text-[#1C1C1C] underline underline-offset-4' : 'text-[#6B645C] hover:text-[#1C1C1C]'}`}
            >
              All pieces
            </button>
            {data.facets.subcategories.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => updateFilter('subcategory', sub === subcategory ? null : sub)}
                className={`text-left text-sm transition-colors ${sub === subcategory ? 'font-medium text-[#1C1C1C] underline underline-offset-4' : 'text-[#6B645C] hover:text-[#1C1C1C]'}`}
              >
                {sub}
              </button>
            ))}
          </div>
        </div>
      )}

      {data && data.facets.sizes.length > 0 && (
        <div className="border-t border-[#E4DDD3] pt-6">
          <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B645C]">Size</h3>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {data.facets.sizes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => updateFilter('size', s === size ? null : s)}
                className={`min-h-[36px] min-w-[40px] rounded-[2px] border px-2.5 text-xs transition-colors ${
                  s === size
                    ? 'border-[#1C1C1C] bg-[#1C1C1C] text-white'
                    : 'border-[#E4DDD3] bg-white text-[#1C1C1C] hover:border-[#1C1C1C]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {data && data.facets.colors.length > 0 && (
        <div className="border-t border-[#E4DDD3] pt-6">
          <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B645C]">Color</h3>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {data.facets.colors.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => updateFilter('color', c.name === color ? null : c.name)}
                className={`flex items-center gap-2 rounded-[2px] px-1.5 py-1 text-left text-xs transition-colors ${
                  c.name === color ? 'bg-[#EDE7DE] font-medium text-[#1C1C1C]' : 'text-[#6B645C] hover:text-[#1C1C1C]'
                }`}
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#1C1C1C]/20"
                  style={{ backgroundColor: c.hex }}
                />
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="border-t border-[#E4DDD3] pt-6">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B645C]">
          Max price
        </h3>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {['2000', '3500', '5000', '8000'].map((limit) => (
            <button
              key={limit}
              type="button"
              onClick={() => updateFilter('maxPrice', maxPrice === limit ? null : limit)}
              className={`rounded-[2px] border px-2.5 py-1.5 text-xs tabular-nums transition-colors ${
                maxPrice === limit
                  ? 'border-[#1C1C1C] bg-[#1C1C1C] text-white'
                  : 'border-[#E4DDD3] bg-white text-[#1C1C1C] hover:border-[#1C1C1C]'
              }`}
            >
              Under ₹{Number(limit).toLocaleString('en-IN')}
            </button>
          ))}
        </div>
      </div>

      {data && data.facets.brands.length > 1 && (
        <div className="border-t border-[#E4DDD3] pt-6">
          <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B645C]">Line</h3>
          <div className="mt-3 flex flex-col gap-1.5">
            {data.facets.brands.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => updateFilter('brand', brand === b ? null : b)}
                className={`text-left text-xs capitalize transition-colors ${brand === b ? 'font-medium text-[#1C1C1C] underline underline-offset-4' : 'text-[#6B645C] hover:text-[#1C1C1C]'}`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="border-t border-[#E4DDD3] pt-6">
        <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#1C1C1C]">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => updateFilter('inStock', e.target.checked ? 'true' : null)}
            className="h-4 w-4 accent-[#3E4A3D]"
          />
          In stock only
        </label>
      </div>

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={clearAll}
          className="text-xs font-medium uppercase tracking-[0.12em] text-[#B4533A] underline underline-offset-4"
        >
          Clear all filters ({activeFilterCount})
        </button>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      {/* Header */}
      <div className="border-b border-[#B8935A]/40 pb-6">
        <p className="text-[11px] uppercase tracking-[0.2em] text-[#8E6E3B]">
          ◆ mitro · {category === 'search' ? 'Results' : 'Collection'}
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-serif text-4xl font-medium text-[#1A1816] sm:text-5xl">
            {title}
          </h1>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-[2px] border border-[#E4DDD3] bg-white px-4 text-xs font-medium uppercase tracking-[0.12em] text-[#1C1C1C] lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
            </button>

            <label className="sr-only" htmlFor="catalog-sort">
              Sort products
            </label>
            <select
              id="catalog-sort"
              value={sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
              className="h-10 rounded-[2px] border border-[#E4DDD3] bg-white px-3 text-xs uppercase tracking-[0.1em] text-[#1C1C1C]"
            >
              <option value="popularity">Popularity</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>
        {data && (
          <p className="mt-2 text-xs text-[#6B645C] tabular-nums">
            Showing {data.items.length} of {data.pagination.total} pieces
          </p>
        )}
      </div>

      {/* Main layout */}
      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <aside className="hidden lg:col-span-3 lg:block">{filtersMarkup}</aside>

        <div className="lg:col-span-9">
          {error && <ErrorBanner message={error.message} requestId={error.requestId} onRetry={fetchCatalog} className="mb-6" />}

          {loading ? (
            <ProductGridSkeleton count={8} />
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title={category === 'search' ? 'No search results found' : 'No pieces match these filters'}
              description="Try adjusting your size, color, or price range to see more from this collection."
              actionLabel={activeFilterCount > 0 ? 'Clear filters' : 'Browse all Men'}
              onAction={() => (activeFilterCount > 0 ? clearAll() : updateFilter('subcategory', null))}
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3">
                {data.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {data.pagination.totalPages > 1 && (
                <div className="mt-14 flex items-center justify-center gap-2 border-t border-[#E4DDD3] pt-8">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => updateFilter('page', String(page - 1))}
                    className="h-10 rounded-[2px] border border-[#E4DDD3] bg-white px-4 text-xs uppercase tracking-[0.12em] text-[#1C1C1C] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="px-4 text-xs tabular-nums text-[#6B645C]">
                    Page {page} of {data.pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= data.pagination.totalPages}
                    onClick={() => updateFilter('page', String(page + 1))}
                    className="h-10 rounded-[2px] border border-[#E4DDD3] bg-white px-4 text-xs uppercase tracking-[0.12em] text-[#1C1C1C] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile bottom-sheet filters */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex items-end lg:hidden" role="dialog" aria-modal="true" aria-label="Filter products">
          <div className="absolute inset-0 bg-[#1C1C1C]/45" onClick={() => setMobileFiltersOpen(false)} />
          <div className="relative max-h-[82vh] w-full overflow-y-auto rounded-t-[6px] bg-[#F7F3EE] p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between border-b border-[#E4DDD3] pb-4">
              <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">Filter &amp; Refine</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="flex h-10 w-10 items-center justify-center text-[#1C1C1C]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {filtersMarkup}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="mt-8 h-11 w-full rounded-[2px] bg-[#1C1C1C] text-xs font-medium uppercase tracking-[0.14em] text-white"
            >
              Show results
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
