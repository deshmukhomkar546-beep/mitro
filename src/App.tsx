import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import { trackEvent } from './lib/analytics.ts';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { FeedbackModal } from './components/FeedbackModal.tsx';
import { CookieBanner } from './components/CookieBanner.tsx';
import { ErrorBoundary, ToastStack } from './components/UI.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { CartPage } from './pages/CartPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/AuthPages.tsx';
import { AccountPage } from './pages/AccountPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import {
  AboutPage,
  ContactPage,
  FaqPage,
  NotFoundPage,
  PrivacyPage,
  ShippingReturnsPage,
  TermsPage,
} from './pages/StaticPages.tsx';

function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
    trackEvent('page_view', { path: pathname });
  }, [pathname]);
  return null;
}

function FloatingFeedbackButton() {
  const { openFeedback } = useStore();
  return (
    <button
      type="button"
      onClick={() => openFeedback()}
      aria-label="Share feedback"
      className="fixed bottom-5 left-5 z-30 hidden items-center gap-2 rounded-[2px] border border-[#E4DDD3] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1C1C] shadow-sm transition-colors hover:border-[#3E4A3D] hover:bg-[#F7F3EE] lg:inline-flex"
    >
      <MessageSquare className="h-3.5 w-3.5 text-[#3E4A3D]" />
      Feedback
    </button>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <StoreProvider>
          <RouteEffects />
          <div className="flex min-h-screen flex-col bg-[#F7F3EE] text-[#1C1C1C]">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/men" element={<CatalogPage category="men" />} />
                <Route path="/women" element={<CatalogPage category="women" />} />
                <Route path="/kids" element={<CatalogPage category="kids" />} />
                <Route path="/accessories" element={<CatalogPage category="accessories" />} />
                <Route path="/sale" element={<CatalogPage category="sale" />} />
                <Route path="/search" element={<CatalogPage category="search" />} />
                <Route path="/product/:slug" element={<ProductDetailPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/shipping-returns" element={<ShippingReturnsPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </main>
            <Footer />
            <CartDrawer />
            <FeedbackModal />
            <CookieBanner />
            <FloatingFeedbackButton />
            <ToastStack />
          </div>
        </StoreProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
