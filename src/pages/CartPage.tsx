import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { formatInr } from '../shared/types.ts';
import { ProductVisual } from '../components/ProductVisual.tsx';
import { EmptyState, ErrorBanner } from '../components/UI.tsx';

export function CartPage() {
  const { user, cart, cartLoading, updateCartQuantity, removeCartItem, pushToast } = useStore();
  const navigate = useNavigate();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountInr: number } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCouponBusy(true);
    setCouponError(null);
    try {
      const res = await apiRequest<{ code: string; discountInr: number; message: string }>(
        '/api/coupons/validate',
        { method: 'POST', body: JSON.stringify({ code: couponInput.trim() }) },
      );
      setAppliedCoupon({ code: res.code, discountInr: res.discountInr });
      pushToast(res.message, 'success');
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof ApiClientError ? err.message : 'Unable to apply coupon.');
    } finally {
      setCouponBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" />}
          title="Sign in to view your bag"
          description="Keep your sizes, saved pieces, and coupons synced across sessions."
          actionLabel="Sign in"
          onAction={() => navigate('/login?redirect=/cart')}
        />
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" />}
          title="Your bag is empty"
          description="Explore relaxed linen shirts, dresses, kidswear, and vegetable-tanned leather accessories."
          actionLabel="Start shopping"
          onAction={() => navigate('/women')}
        />
      </div>
    );
  }

  const discount = appliedCoupon ? Math.min(appliedCoupon.discountInr, cart.subtotalInr) : 0;
  const taxable = Math.max(0, cart.subtotalInr - discount);
  const shipping = taxable >= 2500 ? 0 : 149;
  const total = taxable + shipping;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="border-b border-[#E4DDD3] pb-5">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#6B645C]">Shopping Bag</p>
        <h1 className="mt-1 font-serif text-4xl font-medium text-[#1C1C1C]">
          Your Selection ({cart.itemCount})
        </h1>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ul className="divide-y divide-[#E4DDD3] border-b border-[#E4DDD3]">
            {cart.items.map((item) => {
              const hex = item.product.colors.find((c) => c.name === item.color)?.hex ?? '#3E4A3D';
              return (
                <li key={item.id} className="flex gap-5 py-6">
                  <Link
                    to={`/product/${item.product.slug}`}
                    className="h-32 w-24 shrink-0 overflow-hidden rounded-[2px] border border-[#E4DDD3]"
                  >
                    <ProductVisual
                      name={item.product.name}
                      silhouette={item.product.silhouette}
                      colorHex={hex}
                      colorName={item.color}
                      primaryImage={item.product.primaryImage}
                      alt={item.product.imageAlt}
                      className="h-full w-full"
                    />
                  </Link>
                  <div className="flex flex-1 flex-col justify-between">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <Link to={`/product/${item.product.slug}`} className="text-base font-medium text-[#1C1C1C] hover:text-[#B4533A]">
                          {item.product.name}
                        </Link>
                        <p className="mt-1 text-xs text-[#6B645C]">
                          {item.color} · Size {item.size}
                        </p>
                      </div>
                      <p className="text-sm font-medium tabular-nums text-[#1C1C1C]">
                        {formatInr(item.product.priceInr * item.quantity)}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-[2px] border border-[#E4DDD3] bg-white">
                        <button
                          type="button"
                          disabled={cartLoading || item.quantity <= 1}
                          onClick={() => void updateCartQuantity(item.id, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="flex h-9 w-9 items-center justify-center disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-medium tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          disabled={cartLoading || item.quantity >= item.availableStock}
                          onClick={() => void updateCartQuantity(item.id, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="flex h-9 w-9 items-center justify-center disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void removeCartItem(item.id)}
                        className="inline-flex items-center gap-1.5 text-xs text-[#6B645C] hover:text-[#B03A2E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <aside className="lg:col-span-4">
          <div className="rounded-[2px] border border-[#E4DDD3] bg-white p-6">
            <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">Order Summary</h2>

            <form onSubmit={handleApplyCoupon} className="mt-5">
              <label htmlFor="cart-coupon" className="text-[11px] uppercase tracking-[0.12em] text-[#6B645C]">
                Promo code
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="cart-coupon"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="WELCOME10"
                  className="flex-1 rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3 py-2 text-xs uppercase tracking-[0.08em]"
                />
                <button
                  type="submit"
                  disabled={couponBusy}
                  className="inline-flex items-center gap-1 rounded-[2px] border border-[#1C1C1C] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] hover:bg-[#1C1C1C] hover:text-white disabled:opacity-50"
                >
                  {couponBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                  Apply
                </button>
              </div>
              {couponError && <ErrorBanner message={couponError} className="mt-2.5 text-xs" />}
              <p className="mt-2 text-[11px] text-[#6B645C]">
                Try <span className="font-mono">WELCOME10</span>, <span className="font-mono">MITRO500</span>, or <span className="font-mono">LINEN15</span>.
              </p>
            </form>

            <dl className="mt-6 space-y-2.5 border-t border-[#E4DDD3] pt-5 text-sm tabular-nums">
              <div className="flex justify-between text-[#6B645C]">
                <dt>Subtotal</dt>
                <dd>{formatInr(cart.subtotalInr)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#4F7A5A]">
                  <dt>Discount ({appliedCoupon?.code})</dt>
                  <dd>−{formatInr(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between text-[#6B645C]">
                <dt>Shipping</dt>
                <dd>{shipping === 0 ? 'Complimentary' : formatInr(shipping)}</dd>
              </div>
              <div className="flex justify-between border-t border-[#E4DDD3] pt-3 text-base font-medium text-[#1C1C1C]">
                <dt>Total</dt>
                <dd>{formatInr(total)}</dd>
              </div>
            </dl>

            <Link
              to={appliedCoupon ? `/checkout?coupon=${encodeURIComponent(appliedCoupon.code)}` : '/checkout'}
              className="mt-6 flex h-12 items-center justify-center rounded-[2px] bg-[#B4533A] text-xs font-medium uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#96422C]"
            >
              Proceed to Checkout
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
