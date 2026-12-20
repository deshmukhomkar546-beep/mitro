import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, LogOut, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatInr } from '../shared/types.ts';
import { trackEvent } from '../lib/analytics.ts';
import { ProductVisual } from './ProductVisual.tsx';
import { VerifyEmailBanner } from './UI.tsx';

interface SearchSuggestion {
  id: number;
  slug: string;
  name: string;
  categorySlug: string;
  subcategory: string;
  priceInr: number;
  silhouette: string;
  primaryImage: string | null;
  colors: { name: string; hex: string }[];
}

const NAV_LINKS = [
  { to: '/men', label: 'Men' },
  { to: '/women', label: 'Women' },
  { to: '/kids', label: 'Kids' },
  { to: '/accessories', label: 'Accessories' },
  { to: '/sale', label: 'Sale' },
];

export function Navbar() {
  const { user, cart, wishlistIds, setCartDrawerOpen, logout } = useStore();
  const navigate = useNavigate();

  const [announcementVisible, setAnnouncementVisible] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [searching, setSearching] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    } else {
      setQuery('');
      setSuggestions([]);
    }
  }, [searchOpen]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounced search suggestions
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiRequest<{ suggestions: SearchSuggestion[] }>(
          `/api/products/search?q=${encodeURIComponent(trimmed)}`,
        );
        setSuggestions(res.suggestions);
        trackEvent('search', { queryLength: trimmed.length, resultCount: res.suggestions.length });
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchOpen(false);
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="sticky top-0 z-40">
      {announcementVisible && (
        <div className="relative flex h-9 items-center justify-center woven-olive-bg border-b border-[#B8935A]/40 px-10 text-center text-[11px] uppercase tracking-[0.16em] text-[#F5ECDF]">
          <span className="truncate">
            <span className="mr-2 text-[#DFC8A0]">◆</span>
            Complimentary shipping across India over ₹2,500 · Use code WELCOME10
            <span className="ml-2 text-[#DFC8A0]">◆</span>
          </span>
          <button
            type="button"
            onClick={() => setAnnouncementVisible(false)}
            aria-label="Dismiss announcement"
            className="absolute right-3 flex h-7 w-7 items-center justify-center text-[#DFC8A0] transition-colors hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <header className="border-b-2 border-[#B8935A]/35 bg-[#FAF6F0]/95 shadow-[0_6px_24px_-16px_rgba(26,24,22,0.18)] backdrop-blur-sm">
        <div className="mx-auto flex h-[70px] max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          {/* Left: Mobile menu + single-line ornate Wordmark */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="flex h-10 w-10 items-center justify-center text-[#1A1816] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link
              to="/"
              className="font-serif text-[32px] font-semibold italic leading-none tracking-[-0.01em] text-[#1A1816] whitespace-nowrap shrink-0 transition-colors hover:text-[#8E6E3B]"
            >
              mitro
            </Link>
          </div>

          {/* Center: Clean single-line text nav */}
          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-7 md:flex lg:gap-8"
          >
            {NAV_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`underline-slide text-[12px] font-medium uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-colors ${
                  link.label === 'Sale'
                    ? 'text-[#B4533A] hover:text-[#96422C]'
                    : 'text-[#1C1C1C] hover:text-[#3E4A3D]'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Right: Functional utility icons */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search catalog"
              className="flex h-10 w-10 items-center justify-center rounded-[2px] text-[#1C1C1C] transition-colors hover:bg-[#EDE7DE]"
            >
              <Search className="h-[18px] w-[18px]" />
            </button>

            <Link
              to={user ? '/account?tab=wishlist' : '/login?redirect=/account?tab=wishlist'}
              aria-label="Wishlist"
              className="relative hidden h-10 w-10 items-center justify-center rounded-[2px] text-[#1C1C1C] transition-colors hover:bg-[#EDE7DE] sm:flex"
            >
              <Heart className="h-[18px] w-[18px]" />
              {wishlistIds.length > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#3E4A3D] px-1 text-[10px] font-medium tabular-nums text-white">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => (user ? setAccountOpen((v) => !v) : navigate('/login'))}
                aria-label={user ? 'Account menu' : 'Sign in'}
                className="flex h-10 w-10 items-center justify-center rounded-[2px] text-[#1C1C1C] transition-colors hover:bg-[#EDE7DE]"
              >
                <User className="h-[18px] w-[18px]" />
              </button>

              {accountOpen && user && (
                <div className="absolute right-0 mt-2 w-56 rounded-[3px] border border-[#E4DDD3] bg-white py-2 shadow-lg animate-fade-in">
                  <div className="border-b border-[#E4DDD3] px-4 py-2.5">
                    <p className="truncate text-sm font-medium text-[#1C1C1C]">{user.name}</p>
                    <p className="truncate text-xs text-[#6B645C]">{user.email}</p>
                  </div>
                  <Link
                    to="/account"
                    onClick={() => setAccountOpen(false)}
                    className="block px-4 py-2 text-sm text-[#1C1C1C] hover:bg-[#F7F3EE]"
                  >
                    Account &amp; Orders
                  </Link>
                  <Link
                    to="/account?tab=wishlist"
                    onClick={() => setAccountOpen(false)}
                    className="block px-4 py-2 text-sm text-[#1C1C1C] hover:bg-[#F7F3EE]"
                  >
                    Saved Wishlist ({wishlistIds.length})
                  </Link>
                  <Link
                    to="/account?tab=settings"
                    onClick={() => setAccountOpen(false)}
                    className="block px-4 py-2 text-sm text-[#1C1C1C] hover:bg-[#F7F3EE]"
                  >
                    Settings
                  </Link>
                  {user.role === 'admin' && (
                    <Link
                      to="/admin"
                      onClick={() => setAccountOpen(false)}
                      className="block border-t border-[#E4DDD3] px-4 py-2 text-sm font-medium text-[#3E4A3D] hover:bg-[#F7F3EE]"
                    >
                      Admin Dashboard
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      void logout().then(() => navigate('/'));
                    }}
                    className="flex w-full items-center gap-2 border-t border-[#E4DDD3] px-4 py-2 text-left text-sm text-[#B03A2E] hover:bg-[#F7F3EE]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Shopping bag with ${cart.itemCount} items`}
              className="relative flex h-10 items-center gap-1.5 rounded-[2px] px-2.5 text-[#1C1C1C] transition-colors hover:bg-[#EDE7DE]"
            >
              <ShoppingBag className="h-[18px] w-[18px]" />
              <span className="text-xs font-medium tabular-nums">{cart.itemCount}</span>
            </button>
          </div>
        </div>

        {/* Expandable debounced search bar */}
        {searchOpen && (
          <div className="border-t border-[#E4DDD3] bg-white px-4 py-4 animate-fade-in">
            <div className="mx-auto max-w-3xl">
              <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#6B645C]" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search linen shirts, dresses, kurtas, leather totes..."
                  className="w-full rounded-[3px] border border-[#E4DDD3] bg-[#F7F3EE] py-2.5 pl-10 pr-24 text-sm text-[#1C1C1C] placeholder:text-[#6B645C]"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="absolute right-3 text-xs uppercase tracking-[0.12em] text-[#6B645C] hover:text-[#1C1C1C]"
                >
                  Close
                </button>
              </form>

              {query.trim().length > 0 && (
                <div className="mt-3 border-t border-[#E4DDD3] pt-3">
                  {searching ? (
                    <p className="text-xs text-[#6B645C]">Searching catalog...</p>
                  ) : suggestions.length === 0 ? (
                    <p className="text-xs text-[#6B645C]">
                      No direct matches for &ldquo;{query.trim()}&rdquo;. Press Enter to see all results.
                    </p>
                  ) : (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {suggestions.map((s) => (
                        <li key={s.id}>
                          <Link
                            to={`/product/${s.slug}`}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center gap-3 rounded-[2px] p-1.5 transition-colors hover:bg-[#F7F3EE]"
                          >
                            <ProductVisual
                              name={s.name}
                              silhouette={s.silhouette}
                              colorHex={s.colors[0]?.hex ?? '#3E4A3D'}
                              colorName={s.colors[0]?.name ?? 'Natural'}
                              primaryImage={s.primaryImage}
                              alt={s.name}
                              className="h-14 w-11 shrink-0 rounded-[2px]"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#1C1C1C]">{s.name}</p>
                              <p className="text-xs text-[#6B645C] tabular-nums">
                                {s.subcategory} · {formatInr(s.priceInr)}
                              </p>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <VerifyEmailBanner />

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-[#1C1C1C]/45"
            onClick={() => setMobileOpen(false)}
          />
          <nav
            aria-label="Mobile menu"
            className="relative flex h-full w-80 max-w-[85vw] flex-col bg-[#F7F3EE] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E4DDD3] pb-4">
              <span className="font-serif text-2xl font-semibold text-[#1C1C1C]">mitro</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="flex h-11 w-11 items-center justify-center text-[#1C1C1C]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-6 flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[44px] items-center border-b border-[#E4DDD3]/70 text-sm uppercase tracking-[0.14em] ${
                    link.label === 'Sale' ? 'text-[#B4533A]' : 'text-[#1C1C1C]'
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>
            <div className="mt-8 flex flex-col gap-3 text-sm text-[#6B645C]">
              <Link to={user ? '/account' : '/login'} onClick={() => setMobileOpen(false)} className="min-h-[44px] flex items-center text-[#1C1C1C]">
                {user ? `Account (${user.name})` : 'Sign in / Create account'}
              </Link>
              <Link to="/account?tab=wishlist" onClick={() => setMobileOpen(false)} className="min-h-[44px] flex items-center">
                Wishlist ({wishlistIds.length})
              </Link>
              <Link to="/about" onClick={() => setMobileOpen(false)} className="min-h-[44px] flex items-center">
                About mitro
              </Link>
              <Link to="/contact" onClick={() => setMobileOpen(false)} className="min-h-[44px] flex items-center">
                Contact &amp; Support
              </Link>
              {user?.role === 'admin' && (
                <Link to="/admin" onClick={() => setMobileOpen(false)} className="min-h-[44px] flex items-center font-medium text-[#3E4A3D]">
                  Admin Dashboard
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
