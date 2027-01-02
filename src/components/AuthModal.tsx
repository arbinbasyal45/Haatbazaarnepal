import React, { useEffect, useState } from 'react';
import { X, Lock, Mail, User, AlertCircle, CheckCircle2, Send } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import {
  formatOAuthErrorMessage,
  isEmailVerificationError,
  isGoogleAuthEnabled,
  LAST_SIGNUP_EMAIL_KEY,
  parseOAuthCallbackError,
  stripOAuthErrorParams,
} from '../lib/authHelpers';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialError?: string | null;
  initialEmail?: string | null;
  allowResendConfirmation?: boolean;
  onClearInitialError?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialError,
  initialEmail,
  allowResendConfirmation = false,
  onClearInitialError,
}) => {
  const {
    login,
    register,
    resendConfirmationEmail,
    signInWithGoogle,
    resetPassword,
    isConfigured,
  } = useMarketplace();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [showResendButton, setShowResendButton] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const googleAuthEnabled = isGoogleAuthEnabled(import.meta.env.VITE_ENABLE_GOOGLE_AUTH);

  useEffect(() => {
    if (!isOpen) return;

    if (initialEmail) {
      setEmail(initialEmail);
    } else {
      try {
        const saved = window.localStorage.getItem(LAST_SIGNUP_EMAIL_KEY);
        if (saved && !email) setEmail(saved);
      } catch {
        // Ignore storage errors
      }
    }

    if (initialError) {
      setMode('login');
      setErrorMsg(initialError);
      setInfoMsg(null);
      setShowResendButton(
        allowResendConfirmation || isEmailVerificationError(initialError)
      );
      return;
    }

    if (allowResendConfirmation) {
      setShowResendButton(true);
    }

    const urlOAuthErr = parseOAuthCallbackError(window.location.search, window.location.hash);
    if (urlOAuthErr) {
      setMode('login');
      setErrorMsg(urlOAuthErr.message);
      setInfoMsg(null);
      setShowResendButton(urlOAuthErr.isEmailLinkError);
      const cleanedUrl = stripOAuthErrorParams(
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
      window.history.replaceState({}, '', cleanedUrl);
    }
  }, [isOpen, initialError, initialEmail, allowResendConfirmation]);

  if (!isOpen) return null;

  const handleClose = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setShowResendButton(false);
    setIsGoogleLoading(false);
    setIsResending(false);
    if (onClearInitialError) onClearInitialError();
    onClose();
  };

  const switchMode = (next: 'login' | 'register' | 'forgot') => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
    setShowResendButton(false);
    if (onClearInitialError) onClearInitialError();
  };

  const handleResendConfirmation = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('Please enter your email address above first.');
      return;
    }
    setIsResending(true);
    try {
      const res = await resendConfirmationEmail(email);
      if (!res.success) {
        setErrorMsg(res.error || 'Unable to resend confirmation email.');
        return;
      }
      setInfoMsg(`A new confirmation email has been sent to ${email.trim()}. Please check your inbox and spam folder.`);
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowResendButton(false);
    setIsLoading(true);

    try {
      if (mode === 'login') {
        const res = await login(email, password);
        if (!res.success) {
          const rawErr = res.error || 'Unable to sign in.';
          if (isEmailVerificationError(rawErr)) {
            setErrorMsg(formatOAuthErrorMessage(rawErr));
            setShowResendButton(true);
          } else {
            setErrorMsg(rawErr);
          }
          return;
        }
        onClose();
        if (onSuccess) onSuccess();
      } else if (mode === 'register') {
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters.');
          return;
        }
        const res = await register(fullName, email, password);
        if (!res.success) {
          setErrorMsg(res.error || 'Unable to create account.');
          return;
        }
        if (res.needsEmailConfirmation) {
          setInfoMsg(
            `Account created! We sent a confirmation link to ${email.trim()}. Click it to verify your account and return to HaatBazaar.`
          );
          setShowResendButton(true);
          setPassword('');
          return;
        }
        onClose();
        if (onSuccess) onSuccess();
      } else {
        const res = await resetPassword(email);
        if (!res.success) {
          setErrorMsg(res.error || 'Unable to send reset email.');
          return;
        }
        setInfoMsg('Password reset link sent. Please check your email inbox.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!googleAuthEnabled) {
      setErrorMsg(
        'Google Sign-In is coming soon. Please sign in with your email and password instead.'
      );
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    if (onClearInitialError) onClearInitialError();
    setIsGoogleLoading(true);
    try {
      const res = await signInWithGoogle();
      if (!res.success) {
        setErrorMsg(res.error || 'Unable to continue with Google.');
        setIsGoogleLoading(false);
      }
    } catch (err: any) {
      setErrorMsg(formatOAuthErrorMessage(err?.message || 'Unable to continue with Google.'));
      setIsGoogleLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 space-y-5 shadow-2xl relative border border-stone-200">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close authentication modal"
          className="absolute top-5 right-5 text-stone-400 hover:text-stone-700 p-1"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center space-y-1">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-900 text-white font-extrabold text-xl flex items-center justify-center mx-auto shadow-md">
            HB
          </div>
          <h3 id="auth-modal-title" className="text-xl font-black font-serif text-stone-900 pt-1">
            {mode === 'login'
              ? 'Sign in to HaatBazaar'
              : mode === 'register'
              ? 'Create Your Account'
              : 'Reset Your Password'}
          </h3>
          <p className="text-xs text-stone-500">
            {mode === 'login'
              ? 'Access your orders, saved addresses, and wishlist.'
              : mode === 'register'
              ? 'Shop securely across Nepal. New accounts start as Customer; apply to sell anytime.'
              : 'Enter your registered email to receive a password reset link.'}
          </p>
        </div>

        {!isConfigured && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Authentication is waiting for Supabase configuration (<code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_ANON_KEY</code>).
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{infoMsg}</span>
          </div>
        )}

        {showResendButton && mode !== 'forgot' && (
          <button
            type="button"
            onClick={handleResendConfirmation}
            disabled={isResending || !isConfigured}
            className="w-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold py-2.5 px-4 rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isResending ? 'Sending confirmation email...' : 'Resend confirmation email'}</span>
          </button>
        )}

        {mode !== 'forgot' && (
          <div className="flex bg-stone-100 p-1 rounded-xl text-xs font-bold text-stone-600">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 py-2 rounded-lg transition-all ${
                mode === 'login' ? 'bg-white text-stone-900 shadow-xs' : 'hover:text-stone-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex-1 py-2 rounded-lg transition-all ${
                mode === 'register' ? 'bg-white text-stone-900 shadow-xs' : 'hover:text-stone-900'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-fullname" className="block font-bold text-stone-700 mb-1">
                Full Name *
              </label>
              <div className="relative">
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full p-2.5 pl-9 bg-stone-50 border border-stone-200 rounded-xl outline-hidden focus:border-emerald-700"
                />
                <User className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block font-bold text-stone-700 mb-1">
              Email Address *
            </label>
            <div className="relative">
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full p-2.5 pl-9 bg-stone-50 border border-stone-200 rounded-xl outline-hidden focus:border-emerald-700"
              />
              <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auth-password" className="block font-bold text-stone-700">
                  Password *
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[11px] font-semibold text-emerald-800 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full p-2.5 pl-9 bg-stone-50 border border-stone-200 rounded-xl outline-hidden focus:border-emerald-700"
                />
                <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
              </div>
            </div>
          )}

          <div className="pt-1">
            <button
              type="submit"
              disabled={isLoading || !isConfigured}
              className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-black py-3 rounded-xl text-xs transition-colors shadow-md shadow-emerald-900/10 disabled:opacity-50"
            >
              {isLoading
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Create Account'
                : 'Send Reset Link'}
            </button>
          </div>
        </form>

        {mode !== 'forgot' ? (
          <div className="space-y-3">
            <div className="relative text-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-stone-200" />
              </div>
              <span className="relative bg-white px-3 text-[11px] text-stone-400">or</span>
            </div>
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={!googleAuthEnabled || isLoading || isGoogleLoading || !isConfigured}
              className={`w-full border font-bold py-2.5 px-4 rounded-xl text-xs transition-colors flex items-center justify-center gap-2 disabled:cursor-not-allowed ${
                googleAuthEnabled
                  ? 'border-stone-300 hover:bg-stone-50 text-stone-800 disabled:opacity-50'
                  : 'border-stone-200 bg-stone-50 text-stone-400'
              }`}
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill={googleAuthEnabled ? '#4285F4' : '#A8A29E'}
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill={googleAuthEnabled ? '#34A853' : '#A8A29E'}
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill={googleAuthEnabled ? '#FBBC05' : '#A8A29E'}
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill={googleAuthEnabled ? '#EA4335' : '#A8A29E'}
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>
                {!googleAuthEnabled
                  ? 'Continue with Google (Coming Soon)'
                  : isGoogleLoading
                  ? 'Redirecting to Google...'
                  : 'Continue with Google'}
              </span>
            </button>
            {!googleAuthEnabled && (
              <p className="text-center text-[11px] text-stone-500">
                Please sign in with your email and password while Google Sign-In is being enabled.
              </p>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="w-full text-center text-xs font-semibold text-emerald-800 hover:underline"
          >
            Back to Sign In
          </button>
        )}

        <div className="text-center text-[11px] text-stone-400">
          By continuing you agree to HaatBazaar&apos;s Terms of Service and Privacy Policy.
        </div>
      </div>
    </div>
  );
};
