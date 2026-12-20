import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { categories, products } from '../src/db/schema.ts';

export interface ProductQuery {
  category?: string;
  subcategory?: string;
  q?: string;
  size?: string;
  color?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  isSale?: boolean;
  sort?: string;
  page?: number;
  limit?: number;
}

export async function listCategories() {
  return db.select().from(categories).orderBy(asc(categories.sortOrder));
}

export async function listProducts(query: ProductQuery) {
  const conditions = [eq(products.isActive, true)];

  if (query.category && query.category !== 'all') {
    if (query.category === 'sale') {
      conditions.push(eq(products.isSale, true));
    } else {
      conditions.push(eq(products.categorySlug, query.category));
    }
  }

  if (query.subcategory) {
    conditions.push(eq(products.subcategory, query.subcategory));
  }

  if (query.brand) {
    conditions.push(eq(products.brand, query.brand));
  }

  if (query.isNewArrival) {
    conditions.push(eq(products.isNewArrival, true));
  }

  if (query.isBestSeller) {
    conditions.push(eq(products.isBestSeller, true));
  }

  if (query.isSale) {
    conditions.push(eq(products.isSale, true));
  }

  if (query.inStock) {
    conditions.push(gte(products.totalStock, 1));
  }

  if (typeof query.minPrice === 'number' && Number.isFinite(query.minPrice)) {
    conditions.push(gte(products.priceInr, query.minPrice));
  }

  if (typeof query.maxPrice === 'number' && Number.isFinite(query.maxPrice)) {
    conditions.push(lte(products.priceInr, query.maxPrice));
  }

  if (query.q && query.q.trim().length > 0) {
    const term = `%${query.q.trim()}%`;
    conditions.push(
      or(
        ilike(products.name, term),
        ilike(products.subcategory, term),
        ilike(products.categorySlug, term),
        ilike(products.shortDescription, term),
        ilike(products.brand, term),
      )!,
    );
  }

  let orderBy = desc(products.popularity);
  switch (query.sort) {
    case 'newest':
      orderBy = desc(products.createdAt);
      break;
    case 'price_asc':
      orderBy = asc(products.priceInr);
      break;
    case 'price_desc':
      orderBy = desc(products.priceInr);
      break;
    case 'popularity':
    default:
      orderBy = desc(products.popularity);
      break;
  }

  const allMatching = await db
    .select()
    .from(products)
    .where(and(...conditions))
    .orderBy(orderBy, asc(products.id));

  // Filter JSON array fields (size/color) cleanly in memory after indexed SQL filter
  const filtered = allMatching.filter((p) => {
    if (query.size && !p.sizes.includes(query.size)) return false;
    if (query.color && !p.colors.some((c) => c.name.toLowerCase() === query.color!.toLowerCase())) {
      return false;
    }
    return true;
  });

  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(48, Math.max(1, query.limit ?? 12));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;
  const items = filtered.slice(offset, offset + limit);

  // Extract facet options from full category set
  const brands = Array.from(new Set(allMatching.map((p) => p.brand))).sort();
  const sizes = Array.from(new Set(allMatching.flatMap((p) => p.sizes)));
  const colors = Array.from(
    new Map(allMatching.flatMap((p) => p.colors.map((c) => [c.name, c]))).values(),
  );
  const subcategories = Array.from(new Set(allMatching.map((p) => p.subcategory))).sort();

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
    facets: {
      brands,
      sizes,
      colors,
      subcategories,
    },
  };
}

export async function searchSuggestions(q: string) {
  const trimmed = q.trim();
  if (!trimmed) return [];
  const term = `%${trimmed}%`;
  return db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      categorySlug: products.categorySlug,
      subcategory: products.subcategory,
      priceInr: products.priceInr,
      silhouette: products.silhouette,
      primaryImage: products.primaryImage,
      colors: products.colors,
    })
    .from(products)
    .where(
      and(
        eq(products.isActive, true),
        or(
          ilike(products.name, term),
          ilike(products.subcategory, term),
          ilike(products.categorySlug, term),
        ),
      ),
    )
    .orderBy(desc(products.popularity), sql`length(${products.name})`)
    .limit(6);
}
