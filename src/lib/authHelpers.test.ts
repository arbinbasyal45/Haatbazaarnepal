import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOAuthErrorMessage,
  isGoogleAuthEnabled,
  parseOAuthCallbackError,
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

test('parseOAuthCallbackError parses query and hash errors cleanly', () => {
  assert.equal(parseOAuthCallbackError('', ''), null);
  assert.equal(parseOAuthCallbackError('?foo=bar', ''), null);

  const denied = parseOAuthCallbackError(
    '?error=access_denied&error_description=User+cancelled',
    ''
  );
  assert.ok(denied);
  assert.equal(denied.error, 'access_denied');
  assert.match(denied.message, /cancelled/i);

  const hashErr = parseOAuthCallbackError(
    '',
    '#error=server_error&error_code=validation_failed&error_description=Unsupported+provider%3A+provider+is+not+enabled'
  );
  assert.ok(hashErr);
  assert.equal(hashErr.errorCode, 'validation_failed');
  assert.match(hashErr.message, /not enabled yet/i);
});

test('formatOAuthErrorMessage turns raw provider errors into friendly copy', () => {
  assert.match(
    formatOAuthErrorMessage('Unsupported provider: provider is not enabled'),
    /email and password/i
  );
  assert.match(formatOAuthErrorMessage('bad_oauth_state'), /expired/i);
  assert.match(formatOAuthErrorMessage('redirect_uri_mismatch'), /redirect URL/i);
});

test('stripOAuthErrorParams removes only OAuth error parameters', () => {
  assert.equal(
    stripOAuthErrorParams(
      '/',
      '?error=access_denied&error_description=nope&keep=1',
      '#error=server_error&error_code=500'
    ),
    '/?keep=1'
  );
  assert.equal(stripOAuthErrorParams('/shop', '', '#section-2'), '/shop#section-2');
});
