import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Loader2, ShieldAlert } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { formatInr, type OrderRecord, type ProductRecord } from '../shared/types.ts';
import { ErrorBanner } from '../components/UI.tsx';

interface AdminStats {
  totalRevenueInr: number;
  orderCount: number;
  processingCount: number;
  totalProducts: number;
  lowStockCount: number;
  totalUsers: number;
  openFeedback: number;
}

interface AdminUserRow {
  id: number;
  email: string;
  name: string;
  role: string;
  emailVerified: boolean;
  authProvider: string;
  isDeleted: boolean;
  createdAt: string;
}

interface FeedbackRow {
  id: number;
  orderNumber: string | null;
  rating: number;
  category: string;
  message: string;
  email: string | null;
  status: string;
  createdAt: string;
}

interface OutboxRow {
  id: number;
  recipient: string;
  subject: string;
  bodyText: string;
  category: string;
  status: string;
  createdAt: string;
}

export function AdminPage() {
  const { user, authLoading, pushToast } = useStore();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'users' | 'feedback' | 'outbox'>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [feedbackRows, setFeedbackRows] = useState<FeedbackRow[]>([]);
  const [outbox, setOutbox] = useState<OutboxRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, pRes, oRes, uRes, fRes, eRes] = await Promise.all([
        apiRequest<{ stats: AdminStats }>('/api/admin/stats'),
        apiRequest<{ products: ProductRecord[] }>('/api/admin/products'),
        apiRequest<{ orders: OrderRecord[] }>('/api/admin/orders'),
        apiRequest<{ users: AdminUserRow[] }>('/api/admin/users'),
        apiRequest<{ feedback: FeedbackRow[] }>('/api/admin/feedback'),
        apiRequest<{ messages: OutboxRow[] }>('/api/admin/outbox'),
      ]);
      setStats(sRes.stats);
      setProducts(pRes.products);
      setOrders(oRes.orders);
      setUsers(uRes.users);
      setFeedbackRows(fRes.feedback);
      setOutbox(eRes.messages);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load admin dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && user?.role === 'admin') {
      void loadAll();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, user]);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-[#6B645C]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading dashboard...
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-[#B03A2E]" />
        <h1 className="mt-4 font-serif text-3xl font-medium text-[#1C1C1C]">Admin access required</h1>
        <p className="mt-2 text-sm text-[#6B645C]">
          Sign in with an administrator account to manage inventory, orders, users, and customer feedback.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login?redirect=/admin')}
          className="mt-6 rounded-[2px] bg-[#1C1C1C] px-6 py-2.5 text-xs uppercase tracking-[0.14em] text-white"
        >
          Go to sign in
        </button>
      </div>
    );
  }

  const updateOrderStatus = async (orderId: number, status: string) => {
    try {
      await apiRequest(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
      pushToast(`Order updated to ${status}.`, 'success');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Update failed.', 'error');
    }
  };

  const adjustStock = async (prodId: number, nextStock: number) => {
    try {
      await apiRequest(`/api/admin/products/${prodId}`, {
        method: 'PATCH',
        body: JSON.stringify({ totalStock: Math.max(0, nextStock) }),
      });
      setProducts((prev) => prev.map((p) => (p.id === prodId ? { ...p, totalStock: Math.max(0, nextStock) } : p)));
      pushToast('Inventory updated.', 'success');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Could not update stock.', 'error');
    }
  };

  const toggleFeedbackStatus = async (entry: FeedbackRow) => {
    const next = entry.status === 'resolved' ? 'open' : 'resolved';
    try {
      await apiRequest(`/api/admin/feedback/${entry.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      setFeedbackRows((prev) => prev.map((f) => (f.id === entry.id ? { ...f, status: next } : f)));
      pushToast(`Feedback marked ${next}.`, 'success');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Update failed.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4DDD3] pb-5">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#3E4A3D]">mitro Operations</p>
          <h1 className="mt-1 font-serif text-4xl font-medium text-[#1C1C1C]">Admin Dashboard</h1>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="rounded-[2px] border border-[#E4DDD3] bg-white px-4 py-2 text-xs uppercase tracking-[0.12em] text-[#1C1C1C] hover:border-[#1C1C1C]"
        >
          Refresh data
        </button>
      </div>

      <div className="mt-6 flex gap-6 overflow-x-auto border-b border-[#E4DDD3]">
        {(
          [
            ['overview', 'Overview'],
            ['products', `Inventory (${products.length})`],
            ['orders', `Orders (${orders.length})`],
            ['users', `Users (${users.length})`],
            ['feedback', `Feedback (${feedbackRows.length})`],
            ['outbox', 'Email Outbox'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`whitespace-nowrap border-b-2 pb-3 text-xs font-medium uppercase tracking-[0.12em] ${
              tab === id ? 'border-[#1C1C1C] text-[#1C1C1C]' : 'border-transparent text-[#6B645C] hover:text-[#1C1C1C]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadAll} className="mt-6" />}

      {loading ? (
        <div className="flex items-center gap-2 py-16 text-sm text-[#6B645C]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading store records...
        </div>
      ) : tab === 'overview' && stats ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total Revenue', value: formatInr(stats.totalRevenueInr) },
            { label: 'Orders', value: `${stats.orderCount} (${stats.processingCount} processing)` },
            { label: 'Catalog SKUs', value: `${stats.totalProducts} (${stats.lowStockCount} low stock)` },
            { label: 'Customers · Open Feedback', value: `${stats.totalUsers} · ${stats.openFeedback}` },
          ].map((stat) => (
            <div key={stat.label} className="rounded-[2px] border border-[#E4DDD3] bg-white p-6">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6B645C]">{stat.label}</p>
              <p className="mt-2 font-serif text-3xl font-medium tabular-nums text-[#1C1C1C]">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      ) : tab === 'products' ? (
        <div className="mt-6 overflow-x-auto rounded-[2px] border border-[#E4DDD3] bg-white">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[#E4DDD3] bg-[#F7F3EE] text-[11px] uppercase tracking-[0.12em] text-[#6B645C]">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD3]/70">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono text-xs text-[#6B645C]">{p.sku}</td>
                  <td className="px-4 py-3">
                    <Link to={`/product/${p.slug}`} className="font-medium text-[#1C1C1C] hover:text-[#B4533A]">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 capitalize text-[#6B645C]">
                    {p.categorySlug} / {p.subcategory}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{formatInr(p.priceInr)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => void adjustStock(p.id, p.totalStock - 5)} className="h-7 w-7 rounded-[2px] border border-[#E4DDD3] text-xs">
                        −5
                      </button>
                      <span className={`w-10 text-center tabular-nums font-medium ${p.totalStock <= 10 ? 'text-[#B4533A]' : 'text-[#1C1C1C]'}`}>
                        {p.totalStock}
                      </span>
                      <button type="button" onClick={() => void adjustStock(p.id, p.totalStock + 5)} className="h-7 w-7 rounded-[2px] border border-[#E4DDD3] text-xs">
                        +5
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'orders' ? (
        <div className="mt-6 overflow-x-auto rounded-[2px] border border-[#E4DDD3] bg-white">
          {orders.length === 0 ? (
            <p className="p-8 text-sm text-[#6B645C]">No orders placed yet.</p>
          ) : (
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-[#E4DDD3] bg-[#F7F3EE] text-[11px] uppercase tracking-[0.12em] text-[#6B645C]">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DDD3]/70">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono text-xs">{o.orderNumber}</td>
                    <td className="px-4 py-3 text-xs text-[#6B645C]">
                      {new Date(o.createdAt).toLocaleDateString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-xs">{o.shippingAddress.fullName}</td>
                    <td className="px-4 py-3 tabular-nums font-medium">{formatInr(o.totalInr)}</td>
                    <td className="px-4 py-3">
                      <select
                        value={o.status}
                        onChange={(e) => void updateOrderStatus(o.id, e.target.value)}
                        className="rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-2.5 py-1 text-xs"
                      >
                        <option value="processing">Processing</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : tab === 'users' ? (
        <div className="mt-6 overflow-x-auto rounded-[2px] border border-[#E4DDD3] bg-white">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-[#E4DDD3] bg-[#F7F3EE] text-[11px] uppercase tracking-[0.12em] text-[#6B645C]">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Verified</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD3]/70">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium">{u.name}</td>
                  <td className="px-4 py-3 text-xs text-[#6B645C]">{u.email}</td>
                  <td className="px-4 py-3 text-xs uppercase tracking-[0.08em]">{u.role}</td>
                  <td className="px-4 py-3 text-xs">{u.emailVerified ? 'Yes' : 'Pending'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'feedback' ? (
        <div className="mt-6 space-y-3">
          {feedbackRows.length === 0 ? (
            <p className="rounded-[2px] border border-[#E4DDD3] bg-white p-8 text-sm text-[#6B645C]">
              No customer feedback submitted yet.
            </p>
          ) : (
            feedbackRows.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-start justify-between gap-4 rounded-[2px] border border-[#E4DDD3] bg-white p-5">
                <div className="max-w-2xl">
                  <p className="text-xs text-[#6B645C]">
                    {entry.category} · {entry.rating}/5 stars
                    {entry.orderNumber && ` · ${entry.orderNumber}`}
                    {entry.email && ` · ${entry.email}`}
                  </p>
                  <p className="mt-1.5 text-sm text-[#1C1C1C]">{entry.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleFeedbackStatus(entry)}
                  className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 text-xs uppercase tracking-[0.1em] ${
                    entry.status === 'resolved'
                      ? 'border-[#4F7A5A] bg-[#4F7A5A]/10 text-[#4F7A5A]'
                      : 'border-[#E4DDD3] text-[#1C1C1C]'
                  }`}
                >
                  {entry.status === 'resolved' && <Check className="h-3.5 w-3.5" />}
                  {entry.status === 'resolved' ? 'Resolved' : 'Mark resolved'}
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          <p className="text-xs text-[#6B645C]">
            Local preview outbox showing transactional verification, reset, and order emails when SMTP/Resend keys are unset.
          </p>
          {outbox.length === 0 ? (
            <p className="rounded-[2px] border border-[#E4DDD3] bg-white p-8 text-sm text-[#6B645C]">No emails queued yet.</p>
          ) : (
            outbox.map((m) => (
              <article key={m.id} className="rounded-[2px] border border-[#E4DDD3] bg-white p-5">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-[#6B645C]">
                  <span>To: {m.recipient}</span>
                  <span className="uppercase tracking-[0.08em]">{m.category} · {m.status}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-[#1C1C1C]">{m.subject}</p>
                <pre className="mt-2 whitespace-pre-wrap rounded-[2px] bg-[#F7F3EE] p-3 font-mono text-[11px] text-[#4E4841]">
                  {m.bodyText}
                </pre>
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}
