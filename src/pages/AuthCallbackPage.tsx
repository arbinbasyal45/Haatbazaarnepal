import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2, ArrowRight, MailCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useMarketplace } from '../context/MarketplaceContext';
import {
  formatOAuthErrorMessage,
  isEmailVerificationError,
  LAST_SIGNUP_EMAIL_KEY,
  parseAuthCallbackParams,
  stripOAuthErrorParams,
} from '../lib/authHelpers';

interface AuthCallbackPageProps {
  onNavigate: (view: string, data?: any) => void;
  onOpenSignIn: (options?: { email?: string; error?: string; allowResend?: boolean }) => void;
  onEmailConfirmed?: () => void;
}

type CallbackStatus = 'verifying' | 'verified' | 'error';

export const AuthCallbackPage: React.FC<AuthCallbackPageProps> = ({
  onNavigate,
  onOpenSignIn,
  onEmailConfirmed,
}) => {
  const { showToast } = useMarketplace();
  const handledRef = useRef(false);
  const [status, setStatus] = useState<CallbackStatus>('verifying');
  const [hasSession, setHasSession] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [allowResend, setAllowResend] = useState(true);
  const [nextPath, setNextPath] = useState<string | null>(null);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const runCallback = async () => {
      const parsed = parseAuthCallbackParams(window.location.search, window.location.hash);
      setNextPath(parsed.next);

      let fallbackEmail: string | null = parsed.email;
      if (!fallbackEmail) {
        try {
          fallbackEmail = window.localStorage.getItem(LAST_SIGNUP_EMAIL_KEY);
        } catch {
          fallbackEmail = null;
        }
      }
      if (fallbackEmail) setVerifiedEmail(fallbackEmail);

      // Clear sensitive auth query/hash parameters once captured
      const cleanUrl = () => {
        const cleaned = stripOAuthErrorParams(
          window.location.pathname,
          window.location.search,
          window.location.hash
        );
        window.history.replaceState({}, '', cleaned);
      };

      // 1. Handle explicit URL error parameters (e.g., otp_expired, access_denied)
      if (parsed.error) {
        cleanUrl();
        setErrorMessage(parsed.error.message);
        setAllowResend(parsed.error.isEmailLinkError);
        setStatus('error');
        return;
      }

      if (!supabase) {
        cleanUrl();
        setErrorMessage(
          'Supabase is not configured yet. Please check your environment settings and try again.'
        );
        setAllowResend(false);
        setStatus('error');
        return;
      }

      const syncVerifiedSession = async (sessionUserId?: string, sessionEmail?: string | null) => {
        setHasSession(Boolean(sessionUserId));
        if (sessionEmail) setVerifiedEmail(sessionEmail);
        if (sessionUserId && supabase) {
          try {
            await supabase
              .from('profiles')
              .update({ email_verified: true })
              .eq('id', sessionUserId);
          } catch {
            // Non-blocking profile sync
          }
        }
        cleanUrl();
        setStatus('verified');
        showToast('Email confirmed — welcome to HaatBazaar');
        if (onEmailConfirmed) onEmailConfirmed();
      };

      try {
        // 2. Token hash verification (email template using token_hash + type)
        if (parsed.tokenHash && parsed.type) {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: parsed.tokenHash,
            type: parsed.type,
          });
          if (error) {
            const { data: existing } = await supabase.auth.getSession();
            if (existing.session?.user) {
              await syncVerifiedSession(existing.session.user.id, existing.session.user.email);
              return;
            }
            cleanUrl();
            setErrorMessage(formatOAuthErrorMessage(error.message));
            setAllowResend(isEmailVerificationError(error.message) || parsed.type === 'signup');
            setStatus('error');
            return;
          }
          await syncVerifiedSession(data.session?.user?.id, data.user?.email || fallbackEmail);
          return;
        }

        // 3. PKCE code exchange (race-safe with Supabase detectSessionInUrl: true)
        if (parsed.code) {
          const { data: preSession } = await supabase.auth.getSession();
          if (preSession.session?.user) {
            await syncVerifiedSession(preSession.session.user.id, preSession.session.user.email);
            return;
          }

          const { data, error } = await supabase.auth.exchangeCodeForSession(parsed.code);
          if (error) {
            // Double-check if SDK auto-exchange succeeded in parallel
            const { data: postSession } = await supabase.auth.getSession();
            if (postSession.session?.user) {
              await syncVerifiedSession(postSession.session.user.id, postSession.session.user.email);
              return;
            }
            cleanUrl();
            setErrorMessage(formatOAuthErrorMessage(error.message));
            setAllowResend(true);
            setStatus('error');
            return;
          }
          await syncVerifiedSession(data.session?.user?.id, data.session?.user?.email || fallbackEmail);
          return;
        }

        // 4. Implicit #access_token=... fragment (handled by SDK + onAuthStateChange)
        if (parsed.hasAccessToken) {
          const { data: initial } = await supabase.auth.getSession();
          if (initial.session?.user) {
            await syncVerifiedSession(initial.session.user.id, initial.session.user.email);
            return;
          }

          const resolved = await new Promise<{ id?: string; email?: string | null } | null>(
            (resolve) => {
              let settled = false;
              const timer = window.setTimeout(() => {
                if (settled) return;
                settled = true;
                sub.subscription.unsubscribe();
                resolve(null);
              }, 3500);

              const { data: sub } = supabase!.auth.onAuthStateChange((_event, session) => {
                if (settled || !session?.user) return;
                settled = true;
                window.clearTimeout(timer);
                sub.subscription.unsubscribe();
                resolve({ id: session.user.id, email: session.user.email });
              });
            }
          );

          await syncVerifiedSession(resolved?.id, resolved?.email || fallbackEmail);
          return;
        }

        // 5. No auth params left (e.g., SDK already processed or cross-device confirmation click)
        const { data: current } = await supabase.auth.getSession();
        if (current.session?.user) {
          await syncVerifiedSession(current.session.user.id, current.session.user.email);
          return;
        }

        cleanUrl();
        setHasSession(false);
        setStatus('verified');
      } catch (err: any) {
        cleanUrl();
        setErrorMessage(
          formatOAuthErrorMessage(err?.message || 'Unable to verify your email link.')
        );
        setAllowResend(true);
        setStatus('error');
      }
    };

    void runCallback();
  }, [onEmailConfirmed, showToast]);

  const handleContinue = () => {
    const clean = nextPath?.replace(/\/+$/, '') || '';
    if (clean === '/cart') {
      onNavigate('cart');
      return;
    }
    if (clean === '/checkout') {
      onNavigate('checkout');
      return;
    }
    if (clean === '/customer-dashboard' || clean === '/account') {
      onNavigate('customer-dashboard');
      return;
    }
    if (clean === '/seller-dashboard') {
      onNavigate('seller-dashboard');
      return;
    }
    if (clean === '/seller-register') {
      onNavigate('seller-register');
      return;
    }
    onNavigate('home');
  };

  return (
    <div className="container mx-auto px-4 py-16 flex justify-center">
      <div className="bg-white rounded-3xl border border-stone-200 shadow-lg max-w-md w-full p-8 text-center space-y-5">
        {status === 'verifying' && (
          <>
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center mx-auto">
              <Loader2 className="w-7 h-7 animate-spin" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-black font-serif text-stone-900">
                Confirming Your Email...
              </h1>
              <p className="text-xs text-stone-500">
                Please wait a moment while we verify your HaatBazaar account.
              </p>
            </div>
          </>
        )}

        {status === 'verified' && (
          <>
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
              {hasSession ? <CheckCircle2 className="w-8 h-8" /> : <MailCheck className="w-8 h-8" />}
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-black font-serif text-stone-900">
                Your email address has been verified
              </h1>
              <p className="text-xs text-stone-600 leading-relaxed">
                {hasSession
                  ? 'Email confirmed — welcome to HaatBazaar! You are now signed in and ready to shop.'
                  : 'Your email verification is complete. Please sign in to continue into HaatBazaar.'}
              </p>
            </div>
            {hasSession ? (
              <button
                type="button"
                onClick={handleContinue}
                className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-black text-xs py-3 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-md shadow-emerald-900/10"
              >
                <span>Continue to HaatBazaar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onNavigate('home');
                  onOpenSignIn({
                    email: verifiedEmail || undefined,
                  });
                }}
                className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-black text-xs py-3 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-md shadow-emerald-900/10"
              >
                <span>Sign In to HaatBazaar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-black font-serif text-stone-900">
                Confirmation Link Issue
              </h1>
              <p className="text-xs text-stone-600 leading-relaxed">{errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigate('home');
                onOpenSignIn({
                  email: verifiedEmail || undefined,
                  error: errorMessage || undefined,
                  allowResend,
                });
              }}
              className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-black text-xs py-3 rounded-xl transition-colors"
            >
              Open Sign In &amp; Resend Link
            </button>
          </>
        )}
      </div>
    </div>
  );
};
