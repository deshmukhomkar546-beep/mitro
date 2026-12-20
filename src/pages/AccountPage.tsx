import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Heart, Loader2, MapPin, Package, Trash2, User } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import {
  formatInr,
  ORDER_STATUS_LABELS,
  type AddressRecord,
  type OrderRecord,
  type ProductRecord,
} from '../shared/types.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { EmptyState, ErrorBanner } from '../components/UI.tsx';

export function AccountPage() {
  const { user, authLoading, refreshSession, pushToast, openFeedback } = useStore();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'orders';

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [wishlist, setWishlist] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Profile form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Address form
  const [addrForm, setAddrForm] = useState({
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
    label: 'Home' as 'Home' | 'Work' | 'Other',
    isDefault: true,
  });

  // Delete account modal
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login?redirect=/account', { replace: true });
    }
  }, [authLoading, navigate, user]);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone ?? '');
    setLoading(true);
    setError(null);
    Promise.all([
      apiRequest<{ orders: OrderRecord[] }>('/api/orders'),
      apiRequest<{ addresses: AddressRecord[] }>('/api/addresses'),
      apiRequest<{ items: ProductRecord[] }>('/api/wishlist'),
    ])
      .then(([oRes, aRes, wRes]) => {
        setOrders(oRes.orders);
        setAddresses(aRes.addresses);
        setWishlist(wRes.items);
      })
      .catch((err) => {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load your account data.');
      })
      .finally(() => setLoading(false));
  }, [user]);

  if (authLoading || !user) {
    return (
      <div className="mx-auto flex max-w-4xl items-center justify-center py-24 text-sm text-[#6B645C]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading account...
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), phone: phone.trim() }),
      });
      await refreshSession();
      pushToast('Profile updated.', 'success');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Could not update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ address: AddressRecord }>('/api/addresses', {
        method: 'POST',
        body: JSON.stringify(addrForm),
      });
      setAddresses((prev) => [res.address, ...prev]);
      setAddrForm({
        fullName: '',
        phone: '',
        line1: '',
        line2: '',
        city: '',
        state: '',
        pincode: '',
        label: 'Home',
        isDefault: false,
      });
      pushToast('Address saved.', 'success');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Could not save address.', 'error');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      await apiRequest(`/api/addresses/${id}`, { method: 'DELETE' });
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      pushToast('Address removed.', 'info');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Could not delete address.', 'error');
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    setDeleting(true);
    try {
      await apiRequest('/api/account', {
        method: 'DELETE',
        body: JSON.stringify({
          confirmation: deleteConfirmText.trim(),
          ...(user.authProvider === 'local' ? { password: deletePassword } : {}),
        }),
      });
      await refreshSession();
      pushToast('Your account has been deleted.', 'info');
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err instanceof ApiClientError ? err.message : 'Unable to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  const tabs = [
    { id: 'orders', label: 'Orders' },
    { id: 'addresses', label: 'Addresses' },
    { id: 'wishlist', label: `Wishlist (${wishlist.length})` },
    { id: 'settings', label: 'Profile & Settings' },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4DDD3] pb-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#6B645C]">My Account</p>
          <h1 className="mt-1 font-serif text-4xl font-medium text-[#1C1C1C]">{user.name}</h1>
          <p className="mt-1 text-xs text-[#6B645C]">
            {user.email} · {user.emailVerified ? 'Verified email' : 'Verification pending'}
          </p>
        </div>
        {user.role === 'admin' && (
          <Link
            to="/admin"
            className="rounded-[2px] border border-[#3E4A3D] bg-[#3E4A3D] px-4 py-2 text-xs font-medium uppercase tracking-[0.12em] text-white"
          >
            Admin Dashboard
          </Link>
        )}
      </div>

      {/* Tabs */}
      <div className="mt-6 flex gap-6 overflow-x-auto border-b border-[#E4DDD3]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSearchParams({ tab: tab.id })}
            className={`whitespace-nowrap border-b-2 pb-3 text-xs font-medium uppercase tracking-[0.14em] transition-colors ${
              activeTab === tab.id
                ? 'border-[#1C1C1C] text-[#1C1C1C]'
                : 'border-transparent text-[#6B645C] hover:text-[#1C1C1C]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} className="mt-6" />}

      <div className="mt-8">
        {loading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-[#6B645C]">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading...
          </div>
        ) : activeTab === 'orders' ? (
          orders.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" />}
              title="No orders yet"
              description="Once you place an order, tracking updates and receipts will appear here."
              actionLabel="Browse collection"
              onAction={() => navigate('/women')}
            />
          ) : (
            <div className="space-y-5">
              {orders.map((order) => (
                <article key={order.id} className="rounded-[2px] border border-[#E4DDD3] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4DDD3] pb-4">
                    <div>
                      <p className="font-mono text-sm font-medium text-[#1C1C1C]">{order.orderNumber}</p>
                      <p className="mt-0.5 text-xs text-[#6B645C]">
                        Placed {new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        {order.trackingCode && ` · Tracking: ${order.trackingCode}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#3E4A3D]">
                        {ORDER_STATUS_LABELS[order.status] ?? order.status}
                      </p>
                      <p className="mt-0.5 text-sm font-medium tabular-nums text-[#1C1C1C]">
                        {formatInr(order.totalInr)}
                      </p>
                    </div>
                  </div>
                  <ul className="mt-4 divide-y divide-[#E4DDD3]/70 text-sm">
                    {order.items.map((item) => (
                      <li key={item.id} className="flex items-center justify-between py-2.5">
                        <div>
                          <Link to={`/product/${item.productSlug}`} className="font-medium text-[#1C1C1C] hover:text-[#B4533A]">
                            {item.productName}
                          </Link>
                          <p className="text-xs text-[#6B645C]">
                            {item.color} · Size {item.size} × {item.quantity}
                          </p>
                        </div>
                        <span className="tabular-nums text-[#1C1C1C]">{formatInr(item.lineTotalInr)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex justify-end border-t border-[#E4DDD3]/70 pt-3">
                    <button
                      type="button"
                      onClick={() => openFeedback(order.orderNumber)}
                      className="text-xs uppercase tracking-[0.12em] text-[#3E4A3D] underline underline-offset-4"
                    >
                      Share order feedback
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : activeTab === 'addresses' ? (
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              {addresses.length === 0 ? (
                <EmptyState
                  icon={<MapPin className="h-5 w-5" />}
                  title="No saved addresses"
                  description="Add a delivery address for faster checkout."
                />
              ) : (
                addresses.map((addr) => (
                  <div key={addr.id} className="flex items-start justify-between rounded-[2px] border border-[#E4DDD3] bg-white p-5">
                    <div className="text-sm">
                      <p className="font-medium text-[#1C1C1C]">
                        {addr.fullName} · {addr.label}
                        {addr.isDefault && ' (Default)'}
                      </p>
                      <p className="mt-1 text-xs text-[#6B645C]">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} — {addr.pincode}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6B645C]">+91 {addr.phone}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAddress(addr.id)}
                      aria-label="Delete address"
                      className="text-[#6B645C] hover:text-[#B03A2E]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddAddress} className="space-y-3 rounded-[2px] border border-[#E4DDD3] bg-white p-6 lg:col-span-6">
              <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">Add address</h2>
              <input required placeholder="Full name" value={addrForm.fullName} onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })} className="w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <input required type="tel" maxLength={10} placeholder="10-digit mobile" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value.replace(/\D/g, '') })} className="rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
                <input required inputMode="numeric" maxLength={6} placeholder="6-digit PIN" value={addrForm.pincode} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value.replace(/\D/g, '') })} className="rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
              </div>
              <input required placeholder="Street / House No." value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} className="w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
                <input required placeholder="State" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
              </div>
              <button type="submit" className="h-10 rounded-[2px] bg-[#1C1C1C] px-5 text-xs uppercase tracking-[0.12em] text-white">
                Save address
              </button>
            </form>
          </div>
        ) : activeTab === 'wishlist' ? (
          wishlist.length === 0 ? (
            <EmptyState
              icon={<Heart className="h-5 w-5" />}
              title="Your wishlist is empty"
              description="Tap the heart icon on any piece to save it here for later."
              actionLabel="Explore New Arrivals"
              onAction={() => navigate('/women')}
            />
          ) : (
            <div className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
              {wishlist.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            <form onSubmit={handleSaveProfile} className="space-y-4 rounded-[2px] border border-[#E4DDD3] bg-white p-6 lg:col-span-6">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-[#6B645C]" />
                <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">Profile details</h2>
              </div>
              <div>
                <label className="text-xs text-[#6B645C]">Full name</label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
              </div>
              <div>
                <label className="text-xs text-[#6B645C]">Mobile (10 digits)</label>
                <input type="tel" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
              </div>
              <button type="submit" disabled={savingProfile} className="inline-flex h-10 items-center gap-2 rounded-[2px] bg-[#1C1C1C] px-5 text-xs uppercase tracking-[0.12em] text-white disabled:opacity-50">
                {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save changes
              </button>
            </form>

            {/* Danger zone */}
            <div className="rounded-[2px] border border-[#B03A2E]/40 bg-[#B03A2E]/5 p-6 lg:col-span-6">
              <div className="flex items-center gap-2 text-[#B03A2E]">
                <AlertTriangle className="h-4 w-4" />
                <h2 className="font-serif text-2xl font-medium">Danger zone</h2>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#6B645C]">
                Deleting your account permanently removes your profile, saved addresses, wishlist, and active sessions. Completed orders are retained anonymously as required for tax records. Deletion is blocked while any order is actively processing or in transit.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteConfirmText('');
                  setDeletePassword('');
                  setDeleteOpen(true);
                }}
                className="mt-5 rounded-[2px] border border-[#B03A2E] bg-white px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#B03A2E] transition-colors hover:bg-[#B03A2E] hover:text-white"
              >
                Delete my account
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete confirmation modal */}
      {deleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Confirm account deletion">
          <div className="absolute inset-0 bg-[#1C1C1C]/50" onClick={() => setDeleteOpen(false)} />
          <form onSubmit={handleDeleteAccount} className="relative w-full max-w-md space-y-4 rounded-[4px] border border-[#E4DDD3] bg-white p-6 shadow-2xl">
            <h2 className="font-serif text-3xl font-medium text-[#B03A2E]">Delete your account?</h2>
            <p className="text-xs leading-relaxed text-[#6B645C]">
              This permanently removes your profile, addresses, wishlist, and bag. Past order invoices stay anonymized for compliance.
            </p>
            {deleteError && <ErrorBanner message={deleteError} />}
            <div>
              <label className="text-xs text-[#6B645C]">
                Type <span className="font-mono font-semibold text-[#1C1C1C]">DELETE</span> to confirm
              </label>
              <input
                type="text"
                required
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
              />
            </div>
            {user.authProvider === 'local' && (
              <div>
                <label className="text-xs text-[#6B645C]">Current password</label>
                <input
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
                />
              </div>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setDeleteOpen(false)} className="rounded-[2px] border border-[#E4DDD3] px-4 py-2 text-xs uppercase tracking-[0.12em]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={deleting || deleteConfirmText.trim() !== 'DELETE'}
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#B03A2E] px-5 py-2 text-xs uppercase tracking-[0.12em] text-white disabled:opacity-50"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Permanently delete
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
