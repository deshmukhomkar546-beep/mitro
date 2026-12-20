import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { formatInr, type ProductRecord } from '../shared/types.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ProductVisual } from './ProductVisual.tsx';

export function ProductCard({ product }: { product: ProductRecord }) {
  const { wishlistIds, toggleWishlist } = useStore();
  const [activeColorIdx, setActiveColorIdx] = useState(0);

  const isSaved = wishlistIds.includes(product.id);
  const activeColor = product.colors[activeColorIdx] ?? { name: 'Natural', hex: '#3E4A3D' };
  const isOutOfStock = product.totalStock <= 0;
  const label = isOutOfStock
    ? 'Sold out'
    : product.isSale && product.compareAtInr
      ? 'Sale'
      : product.isNewArrival
        ? 'New'
        : null;

  return (
    <article
      className="group flex flex-col rounded-[4px] border border-[#E3D9CB] bg-white p-2.5 luxury-card-shadow transition-all duration-300 hover:-translate-y-1 hover:border-[#B8935A]"
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-[2px] border border-[#E3D9CB]/60 bg-[#EFE6DA]">
        <Link to={`/product/${product.slug}`} className="block h-full w-full">
          <ProductVisual
            name={product.name}
            silhouette={product.silhouette}
            colorHex={activeColor.hex}
            colorName={activeColor.name}
            primaryImage={product.primaryImage}
            alt={product.imageAlt}
            className="h-full w-full"
          />
        </Link>

        {/* Subtle brass corner accents on hover */}
        <span className="pointer-events-none absolute left-1.5 top-1.5 h-3 w-3 border-l border-t border-[#DFC8A0]/0 transition-colors duration-300 group-hover:border-[#DFC8A0]" />
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-3 w-3 border-b border-r border-[#DFC8A0]/0 transition-colors duration-300 group-hover:border-[#DFC8A0]" />

        {label && (
          <span
            className={`pointer-events-none absolute left-2.5 top-2.5 border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] ${
              label === 'Sale'
                ? 'border-[#DFC8A0]/50 bg-[#B4533A] text-white'
                : label === 'Sold out'
                  ? 'border-[#DFC8A0]/40 bg-[#1A1816] text-white'
                  : 'border-[#DFC8A0]/60 bg-[#283328] text-[#FAF6F0]'
            }`}
          >
            {label}
          </span>
        )}

        <button
          type="button"
          onClick={() => void toggleWishlist(product.id, product.name)}
          aria-label={isSaved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full border border-[#E3D9CB] bg-[#FAF6F0]/95 text-[#1A1816] transition-colors hover:border-[#B8935A] hover:bg-white hover:text-[#B4533A]"
        >
          <Heart className={`h-4 w-4 ${isSaved ? 'fill-[#B4533A] text-[#B4533A]' : ''}`} />
        </button>
      </div>

      <div className="mt-3 flex flex-1 flex-col px-1 pb-1">
        <p className="text-[10px] uppercase tracking-[0.15em] text-[#8E6E3B]">
          {product.subcategory} <span className="text-[#DFC8A0]">◆</span> {product.categorySlug}
        </p>
        <Link
          to={`/product/${product.slug}`}
          className="mt-1 font-serif text-[20px] font-medium leading-tight text-[#1A1816] transition-colors hover:text-[#B4533A]"
        >
          {product.name}
        </Link>

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#E3D9CB]/70 pt-2">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-[14px] font-semibold text-[#1A1816]">
              {formatInr(product.priceInr)}
            </span>
            {product.compareAtInr && product.compareAtInr > product.priceInr && (
              <span className="text-[12px] text-[#675F56] line-through">
                {formatInr(product.compareAtInr)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {product.colors.map((c, idx) => (
              <button
                key={c.name}
                type="button"
                onClick={() => setActiveColorIdx(idx)}
                aria-label={`View ${product.name} in ${c.name}`}
                title={c.name}
                className={`h-4 w-4 rounded-full border p-[1.5px] transition-colors ${
                  idx === activeColorIdx ? 'border-[#8E6E3B]' : 'border-[#E3D9CB] hover:border-[#8E6E3B]'
                }`}
              >
                <span
                  className="block h-full w-full rounded-full"
                  style={{ backgroundColor: c.hex }}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}
