import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';

export function Footer() {
  const { openFeedback, pushToast } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), honeypot: '' }),
      });
      pushToast(res.message, 'success');
      setEmail('');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Unable to subscribe right now.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="mt-24 border-t-4 border-[#B8935A]/60 woven-olive-bg text-[#FAF6F0]">
      <div className="border-b border-[#DFC8A0]/20 py-3 text-center text-[11px] uppercase tracking-[0.22em] text-[#DFC8A0]">
        ◆ Crafted in India · Natural Fibers · Timeless Tailoring ◆
      </div>
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Link to="/" className="font-serif text-4xl font-semibold italic tracking-[-0.01em] text-white">
              mitro
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#E3D9CB]">
              Thoughtful Indian essentials woven from European flax linen, organic cotton, and vegetable-tanned leather. Designed in Mumbai, worn everywhere.
            </p>

            <form onSubmit={handleNewsletter} className="mt-6 max-w-sm">
              <label htmlFor="footer-newsletter" className="text-[11px] uppercase tracking-[0.14em] text-[#E4DDD3]">
                Seasonal dispatches
              </label>
              <div className="mt-2 flex">
                <input
                  id="footer-newsletter"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-l-[2px] border border-[#F7F3EE]/25 bg-[#2F382E] px-3.5 py-2.5 text-sm text-white placeholder:text-[#C8C3B9] focus:border-white"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  aria-label="Subscribe to newsletter"
                  className="inline-flex shrink-0 items-center justify-center rounded-r-[2px] bg-[#B4533A] px-4 text-white transition-colors hover:bg-[#96422C] disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                </button>
              </div>
            </form>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8 lg:pl-12">
            <div>
              <h4 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#E4DDD3]">
                Shop
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-[#F7F3EE]/90">
                <li><Link to="/men" className="underline-slide">Men</Link></li>
                <li><Link to="/women" className="underline-slide">Women</Link></li>
                <li><Link to="/kids" className="underline-slide">Kids</Link></li>
                <li><Link to="/accessories" className="underline-slide">Accessories</Link></li>
                <li><Link to="/sale" className="underline-slide">Seasonal Sale</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#E4DDD3]">
                Help
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-[#F7F3EE]/90">
                <li><Link to="/about" className="underline-slide">Our Story</Link></li>
                <li><Link to="/contact" className="underline-slide">Contact Us</Link></li>
                <li><Link to="/faq" className="underline-slide">FAQ</Link></li>
                <li><Link to="/shipping-returns" className="underline-slide">Shipping &amp; Returns</Link></li>
                <li>
                  <button
                    type="button"
                    onClick={() => openFeedback()}
                    className="underline-slide text-left"
                  >
                    Share Feedback
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#E4DDD3]">
                Policies &amp; Connect
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-[#F7F3EE]/90">
                <li><Link to="/privacy" className="underline-slide">Privacy Policy</Link></li>
                <li><Link to="/terms" className="underline-slide">Terms of Service</Link></li>
                <li><a href="https://instagram.com" target="_blank" rel="noreferrer" className="underline-slide">Instagram</a></li>
                <li><a href="https://pinterest.com" target="_blank" rel="noreferrer" className="underline-slide">Pinterest</a></li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-[#F7F3EE]/15 pt-6 text-xs text-[#E4DDD3] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} mitro Apparel Pvt. Ltd. All rights reserved.</p>
          <p className="tracking-[0.06em]">
            UPI · Cards · Razorpay · Stripe · Cash on Delivery
          </p>
        </div>
      </div>
    </footer>
  );
}
