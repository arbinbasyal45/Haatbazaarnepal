export interface ParsedOAuthError {
  error: string;
  errorCode: string | null;
  message: string;
  isEmailLinkError: boolean;
}

export type SupportedOtpType =
  | 'signup'
  | 'email'
  | 'recovery'
  | 'invite'
  | 'magiclink'
  | 'email_change';

export interface ParsedAuthCallback {
  code: string | null;
  tokenHash: string | null;
  type: SupportedOtpType | null;
  hasAccessToken: boolean;
  email: string | null;
  next: string | null;
  error: ParsedOAuthError | null;
}

export const LAST_SIGNUP_EMAIL_KEY = 'haatbazaar_last_signup_email';

const AUTH_CALLBACK_PARAMS = [
  'code',
  'token_hash',
  'type',
  'access_token',
  'refresh_token',
  'expires_in',
  'expires_at',
  'token_type',
  'provider_token',
  'provider_refresh_token',
  'error',
  'error_code',
  'error_description',
];

const VALID_OTP_TYPES = new Set<SupportedOtpType>([
  'signup',
  'email',
  'recovery',
  'invite',
  'magiclink',
  'email_change',
]);

export function isGoogleAuthEnabled(rawFlag?: string | boolean | null): boolean {
  if (typeof rawFlag === 'boolean') return rawFlag;
  if (rawFlag == null) return true;
  const normalized = String(rawFlag).trim().toLowerCase();
  if (!normalized) return true;
  return !['false', '0', 'off', 'no', 'disabled'].includes(normalized);
}

export function sanitizeNextPath(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return null;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
  if (trimmed.includes('://')) return null;
  if (trimmed.startsWith('/auth/callback')) return '/';
  return trimmed;
}

export function buildAuthCallbackUrl(origin: string, nextPath?: string | null): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const safeNext = sanitizeNextPath(nextPath);
  if (safeNext && safeNext !== '/') {
    return `${cleanOrigin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
  }
  return `${cleanOrigin}/auth/callback`;
}

export function isEmailVerificationError(
  rawError?: string | null,
  errorCode?: string | null
): boolean {
  const combined = `${errorCode || ''} ${rawError || ''}`.replace(/\+/g, ' ').toLowerCase();
  return (
    combined.includes('otp_expired') ||
    combined.includes('token has expired') ||
    combined.includes('link has expired') ||
    combined.includes('email link is invalid') ||
    combined.includes('email_not_confirmed') ||
    combined.includes('email not confirmed') ||
    combined.includes('invalid_token') ||
    combined.includes('already been used') ||
    combined.includes('already used') ||
    combined.includes('verification')
  );
}

export function formatOAuthErrorMessage(rawError: string, errorCode?: string | null): string {
  const combined = `${errorCode || ''} ${rawError || ''}`.replace(/\+/g, ' ').trim();
  const lower = combined.toLowerCase();

  if (
    lower.includes('otp_expired') ||
    lower.includes('token has expired') ||
    lower.includes('link has expired') ||
    lower.includes('already been used') ||
    lower.includes('already used')
  ) {
    return 'This email confirmation link has expired or has already been used. Enter your email below and tap "Resend confirmation email" for a fresh link.';
  }

  if (lower.includes('email link is invalid') || lower.includes('invalid_token')) {
    return 'This email confirmation link is invalid. Enter your email below to request a new confirmation link.';
  }

  if (lower.includes('email_not_confirmed') || lower.includes('email not confirmed')) {
    return 'Please confirm your email address before signing in. You can resend the confirmation email below.';
  }

  if (
    lower.includes('provider is not enabled') ||
    lower.includes('unsupported provider') ||
    lower.includes('validation_failed')
  ) {
    return 'Google Sign-In is not enabled yet. Please sign in with your email and password instead.';
  }

  if (
    lower.includes('access_denied') ||
    lower.includes('user cancelled') ||
    lower.includes('canceled')
  ) {
    return 'Sign-in was cancelled. You can try again or sign in with your email and password.';
  }

  if (
    lower.includes('redirect_uri_mismatch') ||
    lower.includes('invalid_redirect') ||
    lower.includes('not allowed')
  ) {
    return 'Google sign-in redirect URL is not authorized yet. Please sign in with your email and password.';
  }

  if (
    lower.includes('bad_oauth_state') ||
    lower.includes('flow_state') ||
    lower.includes('pkce') ||
    lower.includes('invalid_grant')
  ) {
    return 'Your sign-in session expired. Please try again or request a fresh confirmation email below.';
  }

  const cleaned = rawError.replace(/\+/g, ' ').trim();
  return cleaned
    ? `Authentication failed: ${cleaned}. You can try again or sign in with your email and password.`
    : 'Unable to complete authentication. Please try again or use your email and password.';
}

export function parseOAuthCallbackError(search: string, hash: string): ParsedOAuthError | null {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const hashQuery = cleanHash.includes('?') ? cleanHash.split('?')[1] : cleanHash;
  const hashParams = new URLSearchParams(hashQuery);

  const error = hashParams.get('error') || searchParams.get('error');
  const errorCode = hashParams.get('error_code') || searchParams.get('error_code');
  const errorDescription =
    hashParams.get('error_description') || searchParams.get('error_description');

  if (!error && !errorCode && !errorDescription) {
    return null;
  }

  const rawText = errorDescription || error || errorCode || '';
  return {
    error: error || errorCode || 'auth_error',
    errorCode,
    message: formatOAuthErrorMessage(rawText, errorCode),
    isEmailLinkError: isEmailVerificationError(rawText, errorCode),
  };
}

export function parseAuthCallbackParams(search: string, hash: string): ParsedAuthCallback {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const hashQuery = cleanHash.includes('?') ? cleanHash.split('?')[1] : cleanHash;
  const hashParams = new URLSearchParams(hashQuery);

  const code = searchParams.get('code') || hashParams.get('code');
  const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash');
  const rawType = (searchParams.get('type') || hashParams.get('type') || '').toLowerCase();
  const type = VALID_OTP_TYPES.has(rawType as SupportedOtpType)
    ? (rawType as SupportedOtpType)
    : null;
  const hasAccessToken = Boolean(
    hashParams.get('access_token') || searchParams.get('access_token')
  );
  const email = searchParams.get('email') || hashParams.get('email');
  const next = sanitizeNextPath(searchParams.get('next') || hashParams.get('next'));
  const error = parseOAuthCallbackError(search, hash);

  return {
    code,
    tokenHash,
    type,
    hasAccessToken,
    email,
    next,
    error,
  };
}

export function stripOAuthErrorParams(pathname: string, search: string, hash: string): string {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  for (const key of AUTH_CALLBACK_PARAMS) {
    searchParams.delete(key);
  }
  const nextSearch = searchParams.toString();

  let nextHash = '';
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  if (cleanHash) {
    const hashParams = new URLSearchParams(cleanHash);
    let hadAuthParam = false;
    for (const key of AUTH_CALLBACK_PARAMS) {
      if (hashParams.has(key)) {
        hadAuthParam = true;
        hashParams.delete(key);
      }
    }
    if (hadAuthParam) {
      const remaining = hashParams.toString();
      nextHash = remaining ? `#${remaining}` : '';
    } else {
      nextHash = hash;
    }
  }

  return `${pathname || '/'}${nextSearch ? `?${nextSearch}` : ''}${nextHash}`;
}
