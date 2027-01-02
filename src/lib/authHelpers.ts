export interface ParsedOAuthError {
  error: string;
  errorCode: string | null;
  message: string;
}

const OAUTH_ERROR_PARAMS = ['error', 'error_code', 'error_description'];

export function isGoogleAuthEnabled(rawFlag?: string | boolean | null): boolean {
  if (typeof rawFlag === 'boolean') return rawFlag;
  if (rawFlag == null) return true;
  const normalized = String(rawFlag).trim().toLowerCase();
  if (!normalized) return true;
  return !['false', '0', 'off', 'no', 'disabled'].includes(normalized);
}

export function formatOAuthErrorMessage(rawError: string, errorCode?: string | null): string {
  const combined = `${errorCode || ''} ${rawError || ''}`.replace(/\+/g, ' ').trim();
  const lower = combined.toLowerCase();

  if (
    lower.includes('provider is not enabled') ||
    lower.includes('unsupported provider') ||
    lower.includes('validation_failed')
  ) {
    return 'Google Sign-In is not enabled yet. Please sign in with your email and password instead.';
  }

  if (lower.includes('access_denied') || lower.includes('user cancelled') || lower.includes('canceled')) {
    return 'Google sign-in was cancelled. You can try again or sign in with your email and password.';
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
    return 'Your Google sign-in session expired. Please try Continue with Google again or use email and password.';
  }

  if (lower.includes('email_not_confirmed')) {
    return 'Please verify your email address before signing in.';
  }

  const cleaned = rawError.replace(/\+/g, ' ').trim();
  return cleaned
    ? `Google sign-in failed: ${cleaned}. You can also sign in with your email and password.`
    : 'Unable to complete Google sign-in. Please try again or use your email and password.';
}

export function parseOAuthCallbackError(search: string, hash: string): ParsedOAuthError | null {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  // Hash can be either key=value pairs or /route?key=value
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
    error: error || errorCode || 'oauth_error',
    errorCode,
    message: formatOAuthErrorMessage(rawText, errorCode),
  };
}

export function stripOAuthErrorParams(pathname: string, search: string, hash: string): string {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  for (const key of OAUTH_ERROR_PARAMS) {
    searchParams.delete(key);
  }
  const nextSearch = searchParams.toString();

  let nextHash = '';
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  if (cleanHash) {
    const hashParams = new URLSearchParams(cleanHash);
    let hadErrorParam = false;
    for (const key of OAUTH_ERROR_PARAMS) {
      if (hashParams.has(key)) {
        hadErrorParam = true;
        hashParams.delete(key);
      }
    }
    if (hadErrorParam) {
      const remaining = hashParams.toString();
      nextHash = remaining ? `#${remaining}` : '';
    } else {
      nextHash = hash;
    }
  }

  return `${pathname || '/'}${nextSearch ? `?${nextSearch}` : ''}${nextHash}`;
}
