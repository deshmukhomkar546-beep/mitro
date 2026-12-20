import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { trackEvent } from '../lib/analytics.ts';
import { formatInr, type AddressRecord, type OrderRecord } from '../shared/types.ts';
import { ErrorBanner } from '../components/UI.tsx';

export function CheckoutPage() {
  const { user, authLoading, cart, refreshCart, openFeedback, pushToast } = useStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | 'new'>('new');
  const [newAddress, setNewAddress] = useState({
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
    label: 'Home' as 'Home' | 'Work' | 'Other',
  });
  const [deliveryOption, setDeliveryOption] = useState<'standard' | 'express'>('standard');
  const [paymentMethod, setPaymentMethod] = useState<'razorpay_test' | 'stripe_test' | 'cod'>('razorpay_test');
  const [couponCode, setCouponCode] = useState(searchParams.get('coupon') ?? '');
  const [appliedDiscount, setAppliedDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; fieldErrors?: Record<string, string>; requestId?: string } | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login?redirect=/checkout', { replace: true });
    }
  }, [authLoading, navigate, user]);

  useEffect(() => {
    if (!user) return;
    trackEvent('checkout_started', { itemCount: cart.itemCount, subtotal: cart.subtotalInr });
    void apiRequest<{ addresses: AddressRecord[] }>('/api/addresses')
      .then((res) => {
        setAddresses(res.addresses);
        if (res.addresses.length > 0) {
          const def = res.addresses.find((a) => a.isDefault) ?? res.addresses[0];
          setSelectedAddressId(def.id);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!couponCode.trim() || !user || cart.subtotalInr <= 0) {
      setAppliedDiscount(0);
      return;
    }
    void apiRequest<{ discountInr: number }>('/api/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code: couponCode.trim() }),
    })
      .then((r) => setAppliedDiscount(r.discountInr))
      .catch(() => setAppliedDiscount(0));
  }, [couponCode, cart.subtotalInr, user]);

  if (authLoading || !user) {
    return (
      <div className="mx-auto flex max-w-4xl items-center justify-center px-4 py-24 text-sm text-[#6B645C]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading checkout...
      </div>
    );
  }

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="rounded-[4px] border border-[#E4DDD3] bg-white p-8 text-center sm:p-10">
          <CheckCircle2 className="mx-auto h-11 w-11 text-[#4F7A5A]" />
          <p className="mt-4 text-[11px] uppercase tracking-[0.16em] text-[#4F7A5A]">Order Confirmed</p>
          <h1 className="mt-1 font-serif text-4xl font-medium text-[#1C1C1C]">
            Thank you for ordering with mitro
          </h1>
          <p className="mt-2 text-sm text-[#6B645C]">
            Order <span className="font-mono font-medium text-[#1C1C1C]">{confirmedOrder.orderNumber}</span> has been received and is preparing for dispatch.
          </p>

          <dl className="mx-auto mt-6 max-w-sm space-y-2 border-y border-[#E4DDD3] py-4 text-left text-sm tabular-nums">
            <div className="flex justify-between">
              <dt className="text-[#6B645C]">Total charged</dt>
              <dd className="font-medium text-[#1C1C1C]">{formatInr(confirmedOrder.totalInr)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#6B645C]">Payment</dt>
              <dd className="uppercase text-[#1C1C1C]">{confirmedOrder.paymentMethod.replace('_', ' ')}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#6B645C]">Tracking reference</dt>
              <dd className="font-mono text-[#1C1C1C]">{confirmedOrder.trackingCode ?? 'Pending'}</dd>
            </div>
          </dl>

          {/* Post-order experience card */}
          <div className="mt-6 rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] p-5">
            <h2 className="font-serif text-xl font-medium text-[#1C1C1C]">How was your experience?</h2>
            <p className="mt-1 text-xs text-[#6B645C]">
              Let us know if checkout felt smooth or anything could be better.
            </p>
            <button
              type="button"
              onClick={() => openFeedback(confirmedOrder.orderNumber)}
              className="mt-3 rounded-[2px] border border-[#1C1C1C] px-4 py-2 text-xs font-medium uppercase tracking-[0.12em] text-[#1C1C1C] hover:bg-[#1C1C1C] hover:text-white"
            >
              Share feedback
            </button>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/account" className="rounded-[2px] bg-[#1C1C1C] px-6 py-2.5 text-xs uppercase tracking-[0.14em] text-white">
              View orders
            </Link>
            <Link to="/" className="rounded-[2px] border border-[#E4DDD3] px-6 py-2.5 text-xs uppercase tracking-[0.14em] text-[#1C1C1C]">
              Continue shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const taxable = Math.max(0, cart.subtotalInr - appliedDiscount);
  const shipping = deliveryOption === 'express' ? 249 : taxable >= 2500 ? 0 : 149;
  const total = taxable + shipping;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!user.emailVerified) {
      setError({ message: 'Please verify your email address using the banner above before checking out.' });
      return;
    }
    setSubmitting(true);
    try {
      const payload =
        selectedAddressId === 'new'
          ? {
              address: newAddress,
              deliveryOption,
              paymentMethod,
              couponCode: couponCode.trim(),
              notes: notes.trim(),
            }
          : {
              addressId: selectedAddressId,
              deliveryOption,
              paymentMethod,
              couponCode: couponCode.trim(),
              notes: notes.trim(),
            };
      const res = await apiRequest<{ order: OrderRecord }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setConfirmedOrder(res.order);
      trackEvent('order_completed', { totalInr: res.order.totalInr, items: res.order.items.length });
      await refreshCart();
      pushToast(`Order ${res.order.orderNumber} placed.`, 'success');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ message: err.message, fieldErrors: err.fieldErrors, requestId: err.requestId });
      } else {
        setError({ message: 'Could not place order. You have not been charged.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="border-b border-[#E4DDD3] pb-5">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#6B645C]">Checkout</p>
        <h1 className="mt-1 font-serif text-4xl font-medium text-[#1C1C1C]">Complete your order</h1>
      </div>

      {cart.items.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm text-[#6B645C]">Your bag is empty.</p>
          <Link to="/women" className="mt-4 inline-block rounded-[2px] bg-[#1C1C1C] px-6 py-2.5 text-xs uppercase tracking-[0.14em] text-white">
            Browse collection
          </Link>
        </div>
      ) : (
        <form onSubmit={handlePlaceOrder} className="mt-8 grid gap-10 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-7">
            {error && <ErrorBanner message={error.message} requestId={error.requestId} />}

            {/* Address */}
            <section className="rounded-[2px] border border-[#E4DDD3] bg-white p-6">
              <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">1. Delivery address</h2>

              {addresses.length > 0 && (
                <div className="mt-4 space-y-2.5">
                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-[2px] border p-3.5 text-sm ${
                        selectedAddressId === addr.id ? 'border-[#1C1C1C] bg-[#F7F3EE]' : 'border-[#E4DDD3]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="addrChoice"
                        checked={selectedAddressId === addr.id}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="mt-1 accent-[#3E4A3D]"
                      />
                      <div>
                        <p className="font-medium text-[#1C1C1C]">
                          {addr.fullName} · {addr.label}
                        </p>
                        <p className="text-xs text-[#6B645C]">
                          {addr.line1}
                          {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} — {addr.pincode}
                        </p>
                        <p className="text-xs text-[#6B645C]">+91 {addr.phone}</p>
                      </div>
                    </label>
                  ))}
                  <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs font-medium text-[#3E4A3D]">
                    <input
                      type="radio"
                      name="addrChoice"
                      checked={selectedAddressId === 'new'}
                      onChange={() => setSelectedAddressId('new')}
                      className="accent-[#3E4A3D]"
                    />
                    Deliver to a new address
                  </label>
                </div>
              )}

              {selectedAddressId === 'new' && (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="text-xs text-[#6B645C]">Full name</label>
                    <input
                      type="text"
                      required
                      value={newAddress.fullName}
                      onChange={(e) => setNewAddress({ ...newAddress, fullName: e.target.value })}
                      className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
                    />
                    {error?.fieldErrors?.['address.fullName'] && (
                      <p className="mt-1 text-xs text-[#B03A2E]">{error.fieldErrors['address.fullName']}</p>
                    )}
                  </div>
                  <div>
                    <label className="text-xs text-[#6B645C]">Indian mobile (10 digits)</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      value={newAddress.phone}
                      onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value.replace(/\D/g, '') })}
                      className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
                    />
                    {error?.fieldErrors?.['address.phone'] && (
                      <p className="mt-1 text-xs text-[#B03A2E]">{error.fieldErrors['address.phone']}</p>
                    )}
                  </div>
                  <div>
                    <label className="text-xs text-[#6B645C]">PIN code (6 digits)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={newAddress.pincode}
                      onChange={(e) => setNewAddress({ ...newAddress, pincode: e.target.value.replace(/\D/g, '') })}
                      className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
                    />
                    {error?.fieldErrors?.['address.pincode'] && (
                      <p className="mt-1 text-xs text-[#B03A2E]">{error.fieldErrors['address.pincode']}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs text-[#6B645C]">Address line 1</label>
                    <input
                      type="text"
                      required
                      value={newAddress.line1}
                      onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })}
                      className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs text-[#6B645C]">Landmark / Apartment (optional)</label>
                    <input
                      type="text"
                      value={newAddress.line2}
                      onChange={(e) => setNewAddress({ ...newAddress, line2: e.target.value })}
                      className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-[#6B645C]">City</label>
                    <input
                      type="text"
                      required
                      value={newAddress.city}
                      onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                      className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-[#6B645C]">State</label>
                    <input
                      type="text"
                      required
                      value={newAddress.state}
                      onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
                      className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Delivery option */}
            <section className="rounded-[2px] border border-[#E4DDD3] bg-white p-6">
              <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">2. Delivery speed</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className={`flex cursor-pointer items-center justify-between rounded-[2px] border p-4 text-sm ${deliveryOption === 'standard' ? 'border-[#1C1C1C] bg-[#F7F3EE]' : 'border-[#E4DDD3]'}`}>
                  <div className="flex items-center gap-2.5">
                    <input type="radio" checked={deliveryOption === 'standard'} onChange={() => setDeliveryOption('standard')} className="accent-[#3E4A3D]" />
                    <div>
                      <p className="font-medium text-[#1C1C1C]">Standard</p>
                      <p className="text-xs text-[#6B645C]">3–6 business days</p>
                    </div>
                  </div>
                  <span className="text-xs font-medium tabular-nums">
                    {taxable >= 2500 ? 'Free' : '₹149'}
                  </span>
                </label>

                <label className={`flex cursor-pointer items-center justify-between rounded-[2px] border p-4 text-sm ${deliveryOption === 'express' ? 'border-[#1C1C1C] bg-[#F7F3EE]' : 'border-[#E4DDD3]'}`}>
                  <div className="flex items-center gap-2.5">
                    <input type="radio" checked={deliveryOption === 'express'} onChange={() => setDeliveryOption('express')} className="accent-[#3E4A3D]" />
                    <div>
                      <p className="font-medium text-[#1C1C1C]">Express Air</p>
                      <p className="text-xs text-[#6B645C]">1–3 business days</p>
                    </div>
                  </div>
                  <span className="text-xs font-medium tabular-nums">₹249</span>
                </label>
              </div>
            </section>

            {/* Payment */}
            <section className="rounded-[2px] border border-[#E4DDD3] bg-white p-6">
              <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">3. Payment method</h2>
              <div className="mt-4 space-y-2.5 text-sm">
                {[
                  { id: 'razorpay_test', title: 'Razorpay (Test mode)', desc: 'UPI, Netbanking, Credit/Debit cards' },
                  { id: 'stripe_test', title: 'Stripe (Test mode)', desc: 'International & domestic cards' },
                  { id: 'cod', title: 'Cash on Delivery', desc: 'Pay in cash or UPI upon delivery' },
                ].map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-[2px] border p-4 ${
                      paymentMethod === opt.id ? 'border-[#1C1C1C] bg-[#F7F3EE]' : 'border-[#E4DDD3]'
                    }`}
                  >
                    <input
                      type="radio"
                      checked={paymentMethod === opt.id}
                      onChange={() => setPaymentMethod(opt.id as typeof paymentMethod)}
                      className="mt-0.5 accent-[#3E4A3D]"
                    />
                    <div>
                      <p className="font-medium text-[#1C1C1C]">{opt.title}</p>
                      <p className="text-xs text-[#6B645C]">{opt.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional delivery note (e.g. leave with reception)"
                className="mt-4 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2 text-xs"
              />
            </section>
          </div>

          <aside className="lg:col-span-5">
            <div className="sticky top-28 rounded-[2px] border border-[#E4DDD3] bg-white p-6">
              <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">Order Summary</h2>
              <ul className="mt-4 max-h-60 divide-y divide-[#E4DDD3] overflow-y-auto text-xs">
                {cart.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3 py-2.5">
                    <div>
                      <p className="font-medium text-[#1C1C1C]">{item.product.name}</p>
                      <p className="text-[#6B645C]">
                        {item.color} · {item.size} × {item.quantity}
                      </p>
                    </div>
                    <span className="tabular-nums text-[#1C1C1C]">
                      {formatInr(item.product.priceInr * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-4">
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Promo code (e.g. WELCOME10)"
                  className="w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3 py-2 text-xs uppercase tracking-[0.08em]"
                />
              </div>

              <dl className="mt-5 space-y-2 border-t border-[#E4DDD3] pt-4 text-sm tabular-nums">
                <div className="flex justify-between text-[#6B645C]">
                  <dt>Subtotal</dt>
                  <dd>{formatInr(cart.subtotalInr)}</dd>
                </div>
                {appliedDiscount > 0 && (
                  <div className="flex justify-between text-[#4F7A5A]">
                    <dt>Discount ({couponCode})</dt>
                    <dd>−{formatInr(appliedDiscount)}</dd>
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

              <button
                type="submit"
                disabled={submitting || !user.emailVerified}
                className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-[2px] bg-[#B4533A] text-xs font-medium uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#96422C] disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {paymentMethod === 'cod' ? 'Place order (COD)' : `Pay ${formatInr(total)} (Test)`}
              </button>
              <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#6B645C]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#4F7A5A]" />
                Totals recalculated securely on the server.
              </p>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
