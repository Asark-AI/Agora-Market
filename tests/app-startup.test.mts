import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceStartup,
  failStartup,
  INITIAL_STARTUP_PROGRESS,
  shouldShowGlobalStartupSplash,
  startupMessage,
} from '../src/lib/app-startup.ts';
import {
  FirebaseStartupError,
  sanitizeFirebaseDiagnostic,
  toFirebaseStartupFailure,
} from '../src/lib/firebase-startup-error.ts';

test('signed-out startup completes only after Firebase and auth restoration', () => {
  let state = INITIAL_STARTUP_PROGRESS;
  state = advanceStartup(state, 'firebase-ready');
  assert.equal(state.startupProgress, 20);
  state = advanceStartup(state, 'auth-listener-ready');
  assert.equal(state.startupProgress, 35);
  state = advanceStartup(state, 'auth-state-restored');
  assert.equal(state.startupProgress, 60);
  assert.notEqual(state.startupProgress, 100);

  state = advanceStartup(state, 'complete');
  assert.equal(state.startupProgress, 100);
  assert.equal(state.startupStage, 'ready');
});

test('authenticated startup advances as token, profile, and seller data resolve', () => {
  let state = INITIAL_STARTUP_PROGRESS;
  for (const milestone of [
    'firebase-ready',
    'auth-listener-ready',
    'auth-state-restored',
    'token-restored',
    'profile-loaded',
    'seller-resolved',
  ] as const) {
    state = advanceStartup(state, milestone);
  }

  assert.equal(state.startupProgress, 95);
  assert.equal(state.startupStage, 'restoring');
  state = advanceStartup(state, 'complete');
  assert.equal(state.startupProgress, 100);
});

test('startup failure freezes real progress and prevents false completion', () => {
  let state = advanceStartup(INITIAL_STARTUP_PROGRESS, 'auth-state-restored');
  state = failStartup(state, {
    code: 'network',
    message: 'Could not reach Agora services.',
  });
  const failedState = advanceStartup(state, 'complete');

  assert.equal(failedState.startupProgress, 60);
  assert.equal(failedState.startupStage, 'error');
  assert.equal(failedState.startupError, 'Could not reach Agora services.');
  assert.equal(failedState.startupErrorCode, 'network');
});

test('retry starts a new attempt from zero and stage messages remain contextual', () => {
  const failed = failStartup(INITIAL_STARTUP_PROGRESS, {
    code: 'configuration-missing',
    message: 'Firebase settings are missing.',
  });
  assert.equal(failed.startupProgress, 0);

  let retry = INITIAL_STARTUP_PROGRESS;
  retry = advanceStartup(retry, 'firebase-ready');
  assert.equal(retry.startupProgress, 20);
  assert.equal(startupMessage('connecting'), 'Connecting to Agora...');
  assert.equal(startupMessage('restoring'), 'Restoring your session...');
});

test('global startup splash is limited to authenticated routes', () => {
  assert.equal(shouldShowGlobalStartupSplash('/'), false);
  assert.equal(shouldShowGlobalStartupSplash('/search'), false);
  assert.equal(shouldShowGlobalStartupSplash('/sign-in'), false);
  assert.equal(shouldShowGlobalStartupSplash('/profile'), true);
  assert.equal(shouldShowGlobalStartupSplash('/dashboard/orders'), true);
  assert.equal(shouldShowGlobalStartupSplash('/super/app/dashboard/analytics'), true);
  assert.equal(shouldShowGlobalStartupSplash('/rider'), false);
  assert.equal(shouldShowGlobalStartupSplash('/rider/demo'), false);
});

test('Firebase initialization failures expose safe structured messages', () => {
  const error = new FirebaseStartupError(
    'configuration-missing',
    'Firebase config is incomplete.',
    'Missing configuration names: NEXT_PUBLIC_FIREBASE_API_KEY',
  );
  const failure = toFirebaseStartupFailure(error);

  assert.equal(failure.code, 'configuration-missing');
  assert.match(failure.message, /missing Firebase settings/);
  const networkError = Object.assign(new Error('offline'), { code: 'auth/network-request-failed' });
  const unsupportedError = Object.assign(new Error('unsupported'), {
    code: 'auth/operation-not-supported-in-this-environment',
  });
  const invalidKeyError = Object.assign(new Error('API key not valid'), {
    code: 'auth/invalid-api-key',
  });
  const timeoutError = Object.assign(new Error('deadline exceeded'), {
    code: 'firestore/deadline-exceeded',
  });
  assert.equal(toFirebaseStartupFailure(networkError).code, 'network');
  assert.equal(toFirebaseStartupFailure(unsupportedError).code, 'unsupported-browser');
  assert.equal(toFirebaseStartupFailure(invalidKeyError).code, 'configuration-invalid');
  assert.equal(toFirebaseStartupFailure(timeoutError).code, 'timeout');
});

test('Firebase development diagnostics redact API keys, tokens, and bearer credentials', () => {
  const diagnostic = sanitizeFirebaseDiagnostic(new Error(
    'Request failed for https://example.test/?key=AIzaSyDUMMYSECRETKEYWITHMORETHAN20CHARS&token=private-token Bearer bearer-secret',
  ));

  assert.doesNotMatch(diagnostic, /AIzaSyDUMMYSECRETKEYWITHMORETHAN20CHARS|private-token|bearer-secret/);
  assert.match(diagnostic, /\[redacted\]/);
});
