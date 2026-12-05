import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LOCAL_FIREBASE_EMULATOR_PROJECT_ID,
  shouldUseLocalFirebaseEmulators,
} from '../src/lib/firebase-emulator-config.ts';

test('local Firebase emulators require an explicit development-only flag', () => {
  assert.equal(shouldUseLocalFirebaseEmulators({
    NODE_ENV: 'development',
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS: 'true',
  }), true);
  assert.equal(shouldUseLocalFirebaseEmulators({
    NODE_ENV: 'production',
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS: 'true',
  }), false);
  assert.equal(shouldUseLocalFirebaseEmulators({
    NODE_ENV: 'development',
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS: 'false',
  }), false);
});

test('local emulator project is isolated from deployed Firebase projects', () => {
  assert.equal(LOCAL_FIREBASE_EMULATOR_PROJECT_ID, 'demo-agora-local');
});
