/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { MarketplaceProvider, useMarketplace } from './context/MarketplaceContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { AuthModal } from './components/AuthModal';
import {
  LAST_SIGNUP_EMAIL_KEY,
  parseAuthCallbackParams,
  stripOAuthErrorParams,
} from './lib/authHelpers';
import { supabase } from './lib/supabase';
import { CheckCircle2, X } from 'lucide-react';

// Pages
import { HomePage } from './pages/HomePage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { SearchFilterPage } from './pages/SearchFilterPage';
import { CartCheckoutPage } from './pages/CartCheckoutPage';
import { CustomerDashboard } from './pages/CustomerDashboard';
import { SellerDashboard } from './pages/SellerDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { SellerRegistrationPage } from './pages/SellerRegistrationPage';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { FaqPage } from './pages/FaqPage';
import { PaymentSuccessPage } from './pages/PaymentSuccessPage';
import { PaymentFailurePage } from './pages/PaymentFailurePage';
import { KhaltiCallbackPage } from './pages/KhaltiCallbackPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';

function getInitialViewFromPath(): string {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/auth/callback') return 'auth-callback';
  if (path === '/payment-success') return 'payment-success';
  if (path === '/payment-failed') return 'payment-failed';
  if (path === '/khalti-callback') return 'khalti-callback';
  return 'home';
}

function MarketplaceApp() {
  const [activeView, setActiveView] = useState<string>(getInitialViewFromPath);
  const [viewParams, setViewParams] = useState<any>({});
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [prefillAuthEmail, setPrefillAuthEmail] = useState<string | null>(null);
  const [allowResendAuth, setAllowResendAuth] = useState(false);
  const [emailConfirmedBanner, setEmailConfirmedBanner] = useState<string | null>(null);
  const { toastMessage } = useMarketplace();

  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '');
    if (
      path === '/auth/callback' ||
      path === '/payment-success' ||
      path === '/payment-failed' ||
      path === '/khalti-callback'
    ) {
      return;
    }
    const parsed = parseAuthCallbackParams(window.location.search, window.location.hash);

    let fallbackEmail = parsed.email;
    if (!fallbackEmail) {
      try {
        fallbackEmail = window.localStorage.getItem(LAST_SIGNUP_EMAIL_KEY);
      } catch {
        fallbackEmail = null;
      }
    }

    if (parsed.error) {
      setOauthError(parsed.error.message);
      setPrefillAuthEmail(fallbackEmail || null);
      setAllowResendAuth(parsed.error.isEmailLinkError);
      setIsAuthModalOpen(true);
      const cleanedUrl = stripOAuthErrorParams(
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
      window.history.replaceState({}, '', cleanedUrl);
      return;
    }

    // Fallback handling when Supabase redirects back to "/" with ?code=, ?token_hash=, or #access_token=
    if (parsed.code || (parsed.tokenHash && parsed.type) || parsed.hasAccessToken) {
      const handleRootFallback = async () => {
        if (!supabase) return;
        if (parsed.tokenHash && parsed.type) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: parsed.tokenHash,
            type: parsed.type,
          });
          if (error) {
            setOauthError(
              'This email confirmation link has expired or has already been used. Enter your email below and tap "Resend confirmation email".'
            );
            setPrefillAuthEmail(fallbackEmail || null);
            setAllowResendAuth(true);
            setIsAuthModalOpen(true);
          } else {
            setEmailConfirmedBanner('Email confirmed — welcome to HaatBazaar');
          }
        } else if (parsed.code) {
          const { data: pre } = await supabase.auth.getSession();
          if (!pre.session) {
            const { error } = await supabase.auth.exchangeCodeForSession(parsed.code);
            if (error) {
              const { data: post } = await supabase.auth.getSession();
              if (post.session) {
                setEmailConfirmedBanner('Email confirmed — welcome to HaatBazaar');
              } else {
                setOauthError(
                  'Your confirmation or sign-in link has expired or has already been used. Enter your email below to resend a fresh confirmation link.'
                );
                setPrefillAuthEmail(fallbackEmail || null);
                setAllowResendAuth(true);
                setIsAuthModalOpen(true);
              }
            } else {
              setEmailConfirmedBanner('Email confirmed — welcome to HaatBazaar');
            }
          } else {
            setEmailConfirmedBanner('Email confirmed — welcome to HaatBazaar');
          }
        } else if (parsed.hasAccessToken) {
          setEmailConfirmedBanner('Email confirmed — welcome to HaatBazaar');
        }
        const cleanedUrl = stripOAuthErrorParams(
          window.location.pathname,
          window.location.search,
          window.location.hash
        );
        window.history.replaceState({}, '', cleanedUrl);
      };
      void handleRootFallback();
    }
  }, []);

  const handleOpenSignIn = (options?: {
    email?: string;
    error?: string;
    allowResend?: boolean;
  }) => {
    if (options?.email) setPrefillAuthEmail(options.email);
    if (options?.error) setOauthError(options.error);
    setAllowResendAuth(Boolean(options?.allowResend));
    setIsAuthModalOpen(true);
  };

  const handleNavigate = (view: string, data: any = {}) => {
    setActiveView(view);
    setViewParams(data);
    if (
      window.location.pathname === '/auth/callback' ||
      window.location.pathname === '/payment-success' ||
      window.location.pathname === '/payment-failed' ||
      window.location.pathname === '/khalti-callback'
    ) {
      window.history.replaceState({}, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900 font-sans antialiased selection:bg-emerald-800 selection:text-white">
      {/* Toast Notification Container */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-stone-950 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-2xl border border-stone-800 flex items-center gap-2 max-w-sm animate-bounce">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Responsive Header */}
      <Navbar
        onNavigate={handleNavigate}
        activeView={activeView}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
      />

      {/* Brief post-confirmation banner */}
      {emailConfirmedBanner && (
        <div
          role="status"
          className="bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 flex items-center justify-center gap-2 relative"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{emailConfirmedBanner}</span>
          <button
            type="button"
            onClick={() => setEmailConfirmedBanner(null)}
            aria-label="Dismiss confirmation banner"
            className="absolute right-3 p-1 hover:bg-emerald-800 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Router */}
      <main className="flex-1">
        {activeView === 'auth-callback' && (
          <AuthCallbackPage
            onNavigate={handleNavigate}
            onOpenSignIn={handleOpenSignIn}
            onEmailConfirmed={() =>
              setEmailConfirmedBanner('Email confirmed — welcome to HaatBazaar')
            }
          />
        )}

        {activeView === 'home' && (
          <HomePage
            onNavigate={handleNavigate}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
          />
        )}

        {activeView === 'product-detail' && (
          <ProductDetailPage
            productId={viewParams.productId}
            onNavigate={handleNavigate}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
          />
        )}

        {(activeView === 'search' || activeView === 'category') && (
          <SearchFilterPage
            initialQuery={viewParams.query || ''}
            initialCategory={viewParams.categorySlug || viewParams.category || 'all'}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'cart' && (
          <CartCheckoutPage
            initialStep="cart"
            onNavigate={handleNavigate}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
          />
        )}

        {activeView === 'checkout' && (
          <CartCheckoutPage
            initialStep="checkout"
            onNavigate={handleNavigate}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
          />
        )}

        {(activeView === 'customer-dashboard' || activeView === 'wishlist') && (
          <CustomerDashboard onNavigate={handleNavigate} />
        )}

        {activeView === 'seller-dashboard' && (
          <SellerDashboard onNavigate={handleNavigate} />
        )}

        {activeView === 'admin-dashboard' && (
          <AdminDashboard onNavigate={handleNavigate} />
        )}

        {activeView === 'seller-register' && (
          <SellerRegistrationPage
            onNavigate={handleNavigate}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
          />
        )}

        {activeView === 'track-order' && (
          <TrackOrderPage onNavigate={handleNavigate} />
        )}

        {activeView === 'payment-success' && (
          <PaymentSuccessPage onNavigate={handleNavigate} />
        )}

        {activeView === 'payment-failed' && (
          <PaymentFailurePage onNavigate={handleNavigate} />
        )}

        {activeView === 'khalti-callback' && (
          <KhaltiCallbackPage onNavigate={handleNavigate} />
        )}

        {activeView === 'faq' && <FaqPage />}
      </main>

      {/* Footer */}
      <Footer onNavigate={handleNavigate} />

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        initialError={oauthError}
        initialEmail={prefillAuthEmail}
        allowResendConfirmation={allowResendAuth}
        onClearInitialError={() => {
          setOauthError(null);
          setAllowResendAuth(false);
        }}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={() => handleNavigate('customer-dashboard')}
      />
    </div>
  );
}

export default function App() {
  return (
    <MarketplaceProvider>
      <MarketplaceApp />
    </MarketplaceProvider>
  );
}
