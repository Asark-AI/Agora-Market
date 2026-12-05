import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasTotpSecondFactor } from '../src/lib/admin-mfa.ts';

test('requires a TOTP factor in the Firebase authentication claims', () => {
  assert.equal(hasTotpSecondFactor({ firebase: { sign_in_second_factor: 'totp' } }), true);
  assert.equal(hasTotpSecondFactor({ firebase: { sign_in_second_factor: 'phone' } }), false);
  assert.equal(hasTotpSecondFactor({ firebase: { sign_in_provider: 'password' } }), false);
  assert.equal(hasTotpSecondFactor({}), false);
});
