import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Search } from 'lucide-react';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ErrorBanner } from '../components/UI.tsx';

function EditorialDoc({ eyebrow, title, updated, children }: { eyebrow: string; title: string; updated?: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:py-20">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#6B645C]">{eyebrow}</p>
      <h1 className="mt-2 font-serif text-4xl font-medium text-[#1C1C1C] sm:text-5xl">{title}</h1>
      {updated && <p className="mt-2 text-xs text-[#6B645C]">Last updated: {updated}</p>}
      <div className="mt-10 space-y-6 border-t border-[#E4DDD3] pt-8 text-sm leading-relaxed text-[#4E4841]">
        {children}
      </div>
    </article>
  );
}

export function AboutPage() {
  return (
    <EditorialDoc eyebrow="Our Story" title="Quiet clothing crafted in India">
      <p>
        Founded with a straightforward belief — everyday garments should breathe effortlessly, age with dignity, and be priced honestly — <strong>mitro</strong> works directly with handloom clusters, organic cotton spinners, and vegetable-tanned leather workshops across India.
      </p>
      <p>
        From European flax linen overshirts to hand-spun Gujarat khadi kurtas and tagless organic kidswear, every silhouette is tested across coastal humidity, dry summers, and mild winters so you reach for fewer, better pieces.
      </p>
      <p>
        We produce in measured seasonal runs to eliminate landfill overstock, ship in minimal recyclable paper sleeves, and offer transparent 14-day returns and exchanges across India.
      </p>
      <div className="pt-4">
        <Link to="/women" className="inline-flex h-11 items-center rounded-[2px] bg-[#1C1C1C] px-7 text-xs uppercase tracking-[0.14em] text-white">
          Explore the collection
        </Link>
      </div>
    </EditorialDoc>
  );
}

export function ContactPage() {
  const { pushToast } = useStore();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ ...form, honeypot: '' }),
      });
      pushToast(res.message, 'success');
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to send message right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorialDoc eyebrow="Support" title="Contact mitro">
      <p>
        Questions about sizing, orders, or fabric care? Write to us below or reach our studio Monday–Saturday, 10 AM – 6 PM IST at <span className="font-medium text-[#1C1C1C]">care@mitro.in</span>.
      </p>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={handleSubmit} className="space-y-4 rounded-[2px] border border-[#E4DDD3] bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <input required placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
          <input required type="email" placeholder="Your email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
        </div>
        <input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
        <textarea required rows={4} placeholder="How can we help?" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm" />
        <button type="submit" disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-[2px] bg-[#1C1C1C] px-6 text-xs uppercase tracking-[0.14em] text-white disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Send message
        </button>
      </form>
    </EditorialDoc>
  );
}

export function FaqPage() {
  const items = [
    { q: 'How long does shipping take across India?', a: 'Metro orders usually arrive in 3–4 business days with Standard shipping and 1–2 business days with Express Air. Other PIN codes arrive in 5–7 business days.' },
    { q: 'What is your return and exchange policy?', a: 'Unworn garments with original tags can be returned or exchanged within 14 days of delivery at zero pickup fee for exchanges.' },
    { q: 'Do I need to verify my email before ordering?', a: 'Yes, email verification protects your order receipts and delivery updates. You can browse and build your bag anytime while unverified.' },
    { q: 'Which payment methods do you accept?', a: 'We support Razorpay (UPI, Netbanking, Cards), Stripe, and Cash on Delivery for serviceable Indian PIN codes.' },
  ];
  return (
    <EditorialDoc eyebrow="Help Center" title="Frequently Asked Questions">
      <dl className="divide-y divide-[#E4DDD3]">
        {items.map((item) => (
          <div key={item.q} className="py-5 first:pt-0">
            <dt className="font-serif text-xl font-medium text-[#1C1C1C]">{item.q}</dt>
            <dd className="mt-2 text-sm text-[#6B645C]">{item.a}</dd>
          </div>
        ))}
      </dl>
    </EditorialDoc>
  );
}

export function ShippingReturnsPage() {
  return (
    <EditorialDoc eyebrow="Fulfillment" title="Shipping & Returns">
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">Shipping Rates</h2>
        <p className="mt-2">Standard shipping is complimentary on all orders above ₹2,500 (otherwise ₹149). Express Air shipping is ₹249 flat across India.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">14-Day Returns &amp; Exchanges</h2>
        <p className="mt-2">Request a return or size exchange within 14 days of delivery from your Account page or by writing to care@mitro.in. Refunds are issued to your original payment method within 5–7 business days after quality inspection.</p>
      </section>
    </EditorialDoc>
  );
}

export function PrivacyPage() {
  return (
    <EditorialDoc eyebrow="Legal" title="Privacy Policy" updated="December 2026">
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">1. Data we collect and why</h2>
        <p className="mt-2">We collect your name, email address, optional phone number, delivery addresses, and order history solely to fulfill purchases, send transactional emails (verification, password resets, order updates), and provide customer support.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">2. Storage and protection</h2>
        <p className="mt-2">Passwords are hashed with bcrypt, session tokens are stored hashed in PostgreSQL and transmitted via HttpOnly secure cookies, and all data travels over encrypted HTTPS connections. Payment card details are handled by PCI-compliant payment providers and never stored on mitro servers.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">3. Cookies &amp; analytics</h2>
        <p className="mt-2">Essential cookies keep you signed in and maintain your shopping bag. Optional privacy-friendly analytics only activate after you click Accept on our cookie banner, and never include personal emails, passwords, or payment information.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">4. Third parties</h2>
        <p className="mt-2">We share only the minimum data needed with logistics carriers (shipping address and contact number), transactional email providers, and payment gateways.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">5. Your rights &amp; retention</h2>
        <p className="mt-2">You may access, update, or permanently delete your account anytime from Account → Profile &amp; Settings → Danger zone. Completed tax invoice totals are retained anonymously as required by Indian law.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">6. Children&apos;s data</h2>
        <p className="mt-2">Although we sell childrenswear, accounts are intended for adults aged 18 and older.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">7. Contact</h2>
        <p className="mt-2">For privacy inquiries, email <span className="font-medium text-[#1C1C1C]">privacy@mitro.in</span>.</p>
      </section>
    </EditorialDoc>
  );
}

export function TermsPage() {
  return (
    <EditorialDoc eyebrow="Legal" title="Terms of Service" updated="December 2026">
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">1. Accounts &amp; acceptable use</h2>
        <p className="mt-2">You are responsible for maintaining the confidentiality of your account credentials and for all activity under your account. Fraudulent orders, automated scraping, or abusive submissions may result in suspension.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">2. Orders, pricing &amp; taxes</h2>
        <p className="mt-2">All prices are displayed in Indian Rupees (INR) and include applicable GST unless noted otherwise. Totals and promo discounts are calculated and verified on our servers at checkout.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">3. Payments, shipping &amp; returns</h2>
        <p className="mt-2">Orders may be paid via supported online gateways or Cash on Delivery where serviceable. Unused merchandise with intact tags qualifies for return or exchange within 14 days of delivery.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">4. Intellectual property</h2>
        <p className="mt-2">All mitro branding, photography, garment designs, and copy remain the exclusive property of mitro Apparel Pvt. Ltd.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">5. Limitation of liability &amp; termination</h2>
        <p className="mt-2">To the extent permitted by law, mitro&apos;s liability for any order shall not exceed the total amount paid for that order. You may delete your account at any time once active orders are completed.</p>
      </section>
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1C1C1C]">6. Governing law</h2>
        <p className="mt-2">These terms are governed by the laws of India, with exclusive jurisdiction in the courts of Mumbai, Maharashtra.</p>
      </section>
    </EditorialDoc>
  );
}

export function NotFoundPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-24 text-center">
      <p className="text-[11px] uppercase tracking-[0.18em] text-[#B4533A]">404 · Not Found</p>
      <h1 className="mt-3 font-serif text-5xl font-medium text-[#1C1C1C]">
        This page doesn&apos;t exist
      </h1>
      <p className="mt-3 text-sm text-[#6B645C]">
        The link may be outdated or the garment moved. Search below or step back into a department.
      </p>

      <form onSubmit={handleSearch} className="mx-auto mt-8 flex max-w-md items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B645C]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search mitro..."
            className="h-11 w-full rounded-[2px] border border-[#E4DDD3] bg-white pl-10 pr-3 text-sm"
          />
        </div>
        <button type="submit" className="h-11 rounded-[2px] bg-[#1C1C1C] px-5 text-xs uppercase tracking-[0.12em] text-white">
          Search
        </button>
      </form>

      <div className="mt-8 flex flex-wrap justify-center gap-3 text-xs uppercase tracking-[0.14em]">
        <Link to="/men" className="underline-slide text-[#1C1C1C]">Men</Link>
        <span className="text-[#E4DDD3]">·</span>
        <Link to="/women" className="underline-slide text-[#1C1C1C]">Women</Link>
        <span className="text-[#E4DDD3]">·</span>
        <Link to="/kids" className="underline-slide text-[#1C1C1C]">Kids</Link>
        <span className="text-[#E4DDD3]">·</span>
        <Link to="/accessories" className="underline-slide text-[#1C1C1C]">Accessories</Link>
      </div>

      <Link to="/" className="mt-10 inline-flex h-11 items-center rounded-[2px] border border-[#1C1C1C] px-7 text-xs font-medium uppercase tracking-[0.14em] text-[#1C1C1C] hover:bg-[#1C1C1C] hover:text-white">
        Back to Home
      </Link>
    </div>
  );
}
