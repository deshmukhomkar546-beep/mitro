export interface ProductColor {
  name: string;
  hex: string;
}

export interface ProductRecord {
  id: number;
  slug: string;
  sku: string;
  name: string;
  brand: string;
  categorySlug: 'men' | 'women' | 'kids' | 'accessories' | string;
  subcategory: string;
  priceInr: number;
  compareAtInr: number | null;
  shortDescription: string;
  description: string;
  fabricCare: string;
  fitNotes: string;
  silhouette: string;
  primaryImage: string | null;
  imageAlt: string;
  colors: ProductColor[];
  sizes: string[];
  stockByVariant: Record<string, number>;
  totalStock: number;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isSale: boolean;
  popularity: number;
  ratingAvg: number;
  reviewCount: number;
  isActive: boolean;
  createdAt?: string;
}

export interface CategoryRecord {
  id: number;
  slug: string;
  name: string;
  description: string;
  heroImage: string;
  subcategories: string[];
  sortOrder: number;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string | null;
  role: 'user' | 'admin' | string;
  emailVerified: boolean;
  authProvider: 'local' | 'google' | string;
  createdAt?: string;
}

export interface AddressRecord {
  id: number;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  label: string;
  isDefault: boolean;
}

export interface CartItemRecord {
  id: number;
  productId: number;
  size: string;
  color: string;
  quantity: number;
  availableStock: number;
  product: {
    id: number;
    slug: string;
    name: string;
    brand: string;
    priceInr: number;
    compareAtInr: number | null;
    silhouette: string;
    primaryImage: string | null;
    imageAlt: string;
    colors: ProductColor[];
  };
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentReference: string | null;
  deliveryOption: string;
  subtotalInr: number;
  discountInr: number;
  shippingInr: number;
  taxInr: number;
  totalInr: number;
  couponCode: string | null;
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  trackingCode: string | null;
  notes: string | null;
  createdAt: string;
  items: {
    id: number;
    productId: number | null;
    productName: string;
    productSlug: string;
    size: string;
    color: string;
    unitPriceInr: number;
    quantity: number;
    lineTotalInr: number;
    silhouette: string;
    colorHex: string;
  }[];
}

export interface ReviewRecord {
  id: number;
  productId: number;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
  requestId?: string;
  retryAfter?: number;
}

export const formatInr = (amount: number): string =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);

export const CATEGORY_LABELS: Record<string, string> = {
  men: 'Men',
  women: 'Women',
  kids: 'Kids',
  accessories: 'Accessories',
  sale: 'Sale',
};

export const ORDER_STATUS_LABELS: Record<string, string> = {
  processing: 'Processing',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};
