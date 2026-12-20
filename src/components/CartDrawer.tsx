import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatInr } from '../shared/types.ts';
import { ProductVisual } from './ProductVisual.tsx';
import { EmptyState } from './UI.tsx';

export function CartDrawer() {
  const {
    cart,
    user,
    isCartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeCartItem,
    cartLoading,
  } = useStore();

  if (!isCartDrawerOpen) return null;

  const remainingForFreeShip = Math.max(0, cart.freeShippingThresholdInr - cart.subtotalInr);
  const progressPct = Math.min(100, Math.round((cart.subtotalInr / cart.freeShippingThresholdInr) * 100));

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <div
        className="absolute inset-0 bg-[#1C1C1C]/45 transition-opacity"
        onClick={() => setCartDrawerOpen(false)}
      />

      <aside className="relative flex h-full w-full max-w-md flex-col bg-[#F7F3EE] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E4DDD3] px-6 py-4">
          <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">
            Your Bag <span className="font-sans text-sm text-[#6B645C] tabular-nums">({cart.itemCount})</span>
          </h2>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close bag"
            className="flex h-10 w-10 items-center justify-center text-[#1C1C1C] transition-colors hover:text-[#B4533A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {cart.items.length > 0 && (
          <div className="border-b border-[#E4DDD3] bg-white px-6 py-3">
            <p className="text-xs text-[#6B645C]">
              {remainingForFreeShip === 0
                ? 'You have unlocked complimentary shipping across India.'
                : `Add ${formatInr(remainingForFreeShip)} more for complimentary shipping.`}
            </p>
            <div className="mt-2 h-1 w-full overflow-hidden bg-[#EDE7DE]">
              <div
                className="h-full bg-[#3E4A3D] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {!user ? (
            <EmptyState
              icon={<ShoppingBag className="h-5 w-5" />}
              title="Sign in to view your bag"
              description="Your selected sizes and saved pieces stay synced across devices once signed in."
              actionLabel="Sign in"
              onAction={() => {
                setCartDrawerOpen(false);
                window.location.href = '/login';
              }}
            />
          ) : cart.items.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag className="h-5 w-5" />}
              title="Your bag is empty"
              description="Explore new arrivals in European linen, organic cotton, and vegetable-tanned leather."
              actionLabel="Explore collection"
              onAction={() => setCartDrawerOpen(false)}
            />
          ) : (
            <ul className="divide-y divide-[#E4DDD3]">
              {cart.items.map((item) => {
                const hex = item.product.colors.find((c) => c.name === item.color)?.hex ?? '#3E4A3D';
                return (
                  <li key={item.id} className="flex gap-4 py-4">
                    <Link
                      to={`/product/${item.product.slug}`}
                      onClick={() => setCartDrawerOpen(false)}
                      className="h-24 w-20 shrink-0 overflow-hidden rounded-[2px] border border-[#E4DDD3]"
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

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/product/${item.product.slug}`}
                            onClick={() => setCartDrawerOpen(false)}
                            className="truncate text-sm font-medium text-[#1C1C1C] hover:text-[#B4533A]"
                          >
                            {item.product.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() => void removeCartItem(item.id)}
                            aria-label={`Remove ${item.product.name}`}
                            className="text-[#6B645C] hover:text-[#B03A2E]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-xs text-[#6B645C]">
                          {item.color} · Size {item.size}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-[2px] border border-[#E4DDD3] bg-white">
                          <button
                            type="button"
                            disabled={cartLoading || item.quantity <= 1}
                            onClick={() => void updateCartQuantity(item.id, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            className="flex h-8 w-8 items-center justify-center text-[#1C1C1C] disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={cartLoading || item.quantity >= item.availableStock}
                            onClick={() => void updateCartQuantity(item.id, item.quantity + 1)}
                            aria-label="Increase quantity"
                            className="flex h-8 w-8 items-center justify-center text-[#1C1C1C] disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-medium tabular-nums text-[#1C1C1C]">
                          {formatInr(item.product.priceInr * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="border-t border-[#E4DDD3] bg-white px-6 py-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#6B645C]">Subtotal</span>
              <span className="font-medium tabular-nums text-[#1C1C1C]">
                {formatInr(cart.subtotalInr)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#6B645C]">
              Taxes included. Shipping &amp; coupons calculated at checkout.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                to="/checkout"
                onClick={() => setCartDrawerOpen(false)}
                className="flex h-11 items-center justify-center rounded-[3px] bg-[#B4533A] text-xs font-medium uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#96422C]"
              >
                Checkout
              </Link>
              <Link
                to="/cart"
                onClick={() => setCartDrawerOpen(false)}
                className="flex h-10 items-center justify-center rounded-[3px] border border-[#E4DDD3] text-xs font-medium uppercase tracking-[0.14em] text-[#1C1C1C] transition-colors hover:bg-[#F7F3EE]"
              >
                View full bag
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
