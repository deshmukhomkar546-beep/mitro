import { useState } from 'react';

interface ProductVisualProps {
  name: string;
  silhouette: string;
  colorHex: string;
  colorName: string;
  primaryImage?: string | null;
  alt: string;
  secondaryView?: boolean;
  className?: string;
}

const FALLBACK_IMAGES: Record<string, string> = {
  overshirt: '/src/assets/images/category_men_linen_1797752894124.jpg',
  shirt: '/src/assets/images/men_khadi_shirt_1797755984644.jpg',
  tee: '/src/assets/images/items/men_ivory_tee.jpg',
  jacket: '/src/assets/images/items/men_chore_jacket.jpg',
  dress: '/src/assets/images/category_women_dress_1797752894589.jpg',
  kurta: '/src/assets/images/mens_khadi_kurta_editorial_1797755687885.jpg',
  trouser: '/src/assets/images/men_pleated_trousers_1797755981796.jpg',
  jeans: '/src/assets/images/items/men_selvedge_jeans.jpg',
  knit: '/src/assets/images/category_kids_knit_1797752896221.jpg',
  tote: '/src/assets/images/category_accessories_leather_1797752896698.jpg',
  belt: '/src/assets/images/acc_brass_belt_1797755985299.jpg',
  scarf: '/src/assets/images/items/acc_terracotta_scarf.jpg',
  sunglasses: '/src/assets/images/items/acc_sunglasses_tortoise.jpg',
  wallet: '/src/assets/images/items/acc_cardholder.jpg',
  cap: '/src/assets/images/items/acc_olive_cap.jpg',
};

const SECONDARY_IMAGES: Record<string, string> = {
  overshirt: '/src/assets/images/items/men_overshirt_detail.jpg',
  shirt: '/src/assets/images/items/atelier_folded_linens.jpg',
  tee: '/src/assets/images/items/atelier_folded_linens.jpg',
  jacket: '/src/assets/images/items/atelier_folded_wool.jpg',
  dress: '/src/assets/images/items/women_terracotta_dress_close.jpg',
  kurta: '/src/assets/images/items/men_kurta_detail.jpg',
  trouser: '/src/assets/images/items/atelier_folded_linens.jpg',
  jeans: '/src/assets/images/mens_shirt_trouser_flatlay_1797755687839.jpg',
  knit: '/src/assets/images/items/kids_knit_cuff.jpg',
  tote: '/src/assets/images/items/acc_tote_detail.jpg',
  belt: '/src/assets/images/items/acc_espresso_belt_table.jpg',
  scarf: '/src/assets/images/items/acc_oatmeal_scarf.jpg',
  sunglasses: '/src/assets/images/items/acc_sun_green.jpg',
  wallet: '/src/assets/images/category_accessories_leather_1797752896698.jpg',
  cap: '/src/assets/images/items/acc_cap_strap.jpg',
};

/** Clean framing without distorting scale — object-center for still lifes/garment details, object-top for portraits */
function getObjectPositionClass(imageUrl: string, silhouette: string): string {
  const lower = imageUrl.toLowerCase();
  if (
    lower.includes('/items/acc_') ||
    lower.includes('acc_brass_belt') ||
    lower.includes('atelier_') ||
    lower.includes('jeans') ||
    lower.includes('ivory_tee') ||
    lower.includes('men_pleated_trousers') ||
    lower.includes('category_accessories') ||
    lower.includes('accessories_curated') ||
    lower.includes('trouser') ||
    lower.includes('chinos') ||
    lower.includes('pants') ||
    lower.includes('skirt') ||
    lower.includes('chore_jacket') ||
    lower.includes('terracotta_shirt')
  ) {
    return 'object-center';
  }
  if (silhouette === 'belt' || silhouette === 'wallet' || silhouette === 'sunglasses' || silhouette === 'cap' || silhouette === 'scarf' || silhouette === 'tote') {
    return 'object-center';
  }
  return 'object-top';
}

export function ProductVisual({
  name,
  silhouette,
  colorHex,
  colorName,
  primaryImage,
  alt,
  secondaryView,
  className = '',
}: ProductVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const primarySrc = primaryImage || FALLBACK_IMAGES[silhouette] || '/src/assets/images/hero_editorial_campaign_1797752894125.jpg';
  // Prefer a distinct secondary view that differs from the primary image
  const candidateSecondary = SECONDARY_IMAGES[silhouette] || '/src/assets/images/items/atelier_folded_linens.jpg';
  const secondarySrc = candidateSecondary === primarySrc ? '/src/assets/images/items/atelier_folded_linens.jpg' : candidateSecondary;
  const activeSrc = secondaryView ? secondarySrc : primarySrc;
  const focusClass = getObjectPositionClass(activeSrc, silhouette);

  if (imgFailed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F4ECE1] to-[#E6DAC8] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="h-8 w-8 rounded-full border border-[#B8935A]" style={{ backgroundColor: colorHex }} />
        <p className="mt-3 font-serif text-lg text-[#1A1816]">{name}</p>
        <p className="text-[11px] uppercase tracking-[0.14em] text-[#675F56]">{colorName}</p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#EFE6DA] ${className}`}>
      <img
        src={activeSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06] ${focusClass}`}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#1A1816]/10 to-transparent" />
    </div>
  );
}
