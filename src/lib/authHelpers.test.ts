import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuthCallbackUrl,
  formatOAuthErrorMessage,
  isEmailVerificationError,
  isGoogleAuthEnabled,
  parseAuthCallbackParams,
  parseOAuthCallbackError,
  sanitizeNextPath,
  stripOAuthErrorParams,
} from './authHelpers';

test('isGoogleAuthEnabled defaults to true and respects falsey env strings', () => {
  assert.equal(isGoogleAuthEnabled(undefined), true);
  assert.equal(isGoogleAuthEnabled(''), true);
  assert.equal(isGoogleAuthEnabled('true'), true);
  assert.equal(isGoogleAuthEnabled('1'), true);
  assert.equal(isGoogleAuthEnabled('false'), false);
  assert.equal(isGoogleAuthEnabled('FALSE'), false);
  assert.equal(isGoogleAuthEnabled('0'), false);
  assert.equal(isGoogleAuthEnabled('off'), false);
  assert.equal(isGoogleAuthEnabled('disabled'), false);
});

test('sanitizeNextPath and buildAuthCallbackUrl allow only safe relative return paths', () => {
  assert.equal(sanitizeNextPath('/checkout'), '/checkout');
  assert.equal(sanitizeNextPath('/search?q=tea'), '/search?q=tea');
  assert.equal(sanitizeNextPath('https://evil.com'), null);
  assert.equal(sanitizeNextPath('//evil.com'), null);
  assert.equal(sanitizeNextPath('/auth/callback?next=/cart'), '/');

  assert.equal(
    buildAuthCallbackUrl('https://haatbazaar.example/', '/'),
    'https://haatbazaar.example/auth/callback'
  );
  assert.equal(
    buildAuthCallbackUrl('https://haatbazaar.example', '/checkout'),
    'https://haatbazaar.example/auth/callback?next=%2Fcheckout'
  );
  assert.equal(
    buildAuthCallbackUrl('https://haatbazaar.example', 'https://evil.com'),
    'https://haatbazaar.example/auth/callback'
  );
});

test('parseOAuthCallbackError parses query and hash errors cleanly including otp_expired', () => {
  assert.equal(parseOAuthCallbackError('', ''), null);
  assert.equal(parseOAuthCallbackError('?foo=bar', ''), null);

  const denied = parseOAuthCallbackError(
    '?error=access_denied&error_description=User+cancelled',
    ''
  );
  assert.ok(denied);
  assert.equal(denied.error, 'access_denied');
  assert.match(denied.message, /cancelled/i);
  assert.equal(denied.isEmailLinkError, false);

  const otpExpired = parseOAuthCallbackError(
    '',
    '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
  );
  assert.ok(otpExpired);
  assert.equal(otpExpired.errorCode, 'otp_expired');
  assert.equal(otpExpired.isEmailLinkError, true);
  assert.match(otpExpired.message, /Resend confirmation email/i);

  const hashErr = parseOAuthCallbackError(
    '',
    '#error=server_error&error_code=validation_failed&error_description=Unsupported+provider%3A+provider+is+not+enabled'
  );
  assert.ok(hashErr);
  assert.equal(hashErr.errorCode, 'validation_failed');
  assert.match(hashErr.message, /not enabled yet/i);
});

test('parseAuthCallbackParams detects PKCE code, token_hash, access_token, next, and email', () => {
  const pkce = parseAuthCallbackParams('?code=abc-123&next=%2Fcheckout', '');
  assert.equal(pkce.code, 'abc-123');
  assert.equal(pkce.next, '/checkout');
  assert.equal(pkce.hasAccessToken, false);

  const otp = parseAuthCallbackParams('?token_hash=tok_xyz&type=signup&email=user%40nepal.np', '');
  assert.equal(otp.tokenHash, 'tok_xyz');
  assert.equal(otp.type, 'signup');
  assert.equal(otp.email, 'user@nepal.np');

  const implicit = parseAuthCallbackParams('', '#access_token=jwt123&refresh_token=r1&type=signup');
  assert.equal(implicit.hasAccessToken, true);
  assert.equal(implicit.type, 'signup');
  assert.equal(implicit.error, null);
});

test('formatOAuthErrorMessage and isEmailVerificationError handle auth error copy', () => {
  assert.match(
    formatOAuthErrorMessage('Unsupported provider: provider is not enabled'),
    /email and password/i
  );
  assert.match(formatOAuthErrorMessage('bad_oauth_state'), /expired/i);
  assert.match(formatOAuthErrorMessage('redirect_uri_mismatch'), /redirect URL/i);
  assert.equal(isEmailVerificationError('Email not confirmed'), true);
  assert.equal(isEmailVerificationError('Invalid login credentials'), false);
});

test('stripOAuthErrorParams removes auth callback query and hash parameters', () => {
  assert.equal(
    stripOAuthErrorParams(
      '/',
      '?error=access_denied&error_description=nope&code=xyz&keep=1',
      '#access_token=abc&refresh_token=def&error=server_error&error_code=500'
    ),
    '/?keep=1'
  );
  assert.equal(stripOAuthErrorParams('/shop', '', '#section-2'), '/shop#section-2');
});
