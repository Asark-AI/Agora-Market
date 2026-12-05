import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  acquireSubmissionLock,
  createResentOtpState,
  hasCompletedMarketplaceEmailOtp,
  getEmailVerificationErrorMessage,
  normalizeEmailOtpInput,
  restoreVerifiedSession,
  retrySessionInitialization,
  secondsUntil,
} from '../src/lib/email-verification.ts';
import { getEmailOtpChallengeState } from '../src/lib/server/email-otp-policy.ts';

test('pasted and autofilled codes preserve leading zeroes and accept digits only', () => {
  assert.equal(normalizeEmailOtpInput('004 821'), '004821');
  assert.equal(normalizeEmailOtpInput('code: 004821'), '004821');
  assert.equal(normalizeEmailOtpInput('1234567'), '123456');
});

test('marketplace access requires completed OTP when required or signed in with Google', () => {
  assert.equal(hasCompletedMarketplaceEmailOtp({}), true);
  assert.equal(hasCompletedMarketplaceEmailOtp({
    agora_email_otp_required: true,
    agora_email_otp_verified: false,
  }), false);
  assert.equal(hasCompletedMarketplaceEmailOtp({
    agora_email_otp_required: true,
    agora_email_otp_verified: true,
  }), true);
  assert.equal(hasCompletedMarketplaceEmailOtp({}, 'google.com'), false);
  assert.equal(hasCompletedMarketplaceEmailOtp({
    agora_email_otp_verified: true,
  }, 'google.com'), true);
});

test('expired, pending, locked, and malformed server challenges remain distinct', () => {
  const now = 1_000_000;
  assert.equal(getEmailOtpChallengeState('pending', now + 1, now), 'pending');
  assert.equal(getEmailOtpChallengeState('pending', now, now), 'expired');
  assert.equal(getEmailOtpChallengeState('locked', now + 60_000, now), 'locked');
  assert.equal(getEmailOtpChallengeState('unknown', now + 60_000, now), 'invalid');
});

test('expiry and resend cooldown are derived from absolute server timestamps', () => {
  const now = 10_000;
  const resent = createResentOtpState({ expiresAt: now + 600_000, resendAfter: now + 60_000 }, now);
  assert.deepEqual(resent, { code: '', expiresAt: now + 600_000, resendAfter: now + 60_000 });
  assert.equal(secondsUntil(resent.expiresAt, now), 600);
  assert.equal(secondsUntil(resent.resendAfter, now + 60_000), 0);
  assert.equal(createResentOtpState({}, now).resendAfter, now + 60_000);
});

test('submission lock blocks duplicate submit paths until the request finishes', () => {
  const lock = { current: false };
  assert.equal(acquireSubmissionLock(lock), true);
  assert.equal(acquireSubmissionLock(lock), false);
  lock.current = false;
  assert.equal(acquireSubmissionLock(lock), true);
});

test('invalid, expired, rate-limit, network, and server failures have distinct guidance', () => {
  const messages = [
    getEmailVerificationErrorMessage('invalid_code'),
    getEmailVerificationErrorMessage('expired_code'),
    getEmailVerificationErrorMessage('rate_limited'),
    getEmailVerificationErrorMessage('network_error'),
    getEmailVerificationErrorMessage('server_error'),
  ];
  assert.equal(new Set(messages).size, messages.length);
  assert.match(messages[0], /incorrect/i);
  assert.match(messages[1], /expired/i);
  assert.match(messages[2], /cooldown/i);
  assert.match(messages[3], /connection/i);
  assert.match(messages[4], /not reported as incorrect/i);
  assert.match(getEmailVerificationErrorMessage('email_otp_not_configured'), /not configured/i);
});

test('verified backend state after refresh starts only secure-session initialization', async () => {
  let sessionStarts = 0;
  const status = await restoreVerifiedSession(
    async () => ({ verified: true, expiresAt: null }),
    async () => { sessionStarts += 1; },
  );
  assert.equal(status.verified, true);
  assert.equal(sessionStarts, 1);
});

test('session setup retries without repeating code verification and exposes manual retry', async () => {
  let verificationRequests = 0;
  let sessionAttempts = 0;
  const wait = async () => {};
  const verifyOnceThenStartSession = async () => {
    verificationRequests += 1;
    await retrySessionInitialization(async () => {
      sessionAttempts += 1;
      throw new Error('temporary session failure');
    }, wait);
  };

  await assert.rejects(verifyOnceThenStartSession(), /temporary session failure/);
  assert.equal(verificationRequests, 1);
  assert.equal(sessionAttempts, 3);

  await retrySessionInitialization(async () => {
    sessionAttempts += 1;
  }, wait);
  assert.equal(verificationRequests, 1);
  assert.equal(sessionAttempts, 4);
});

test('verification success followed by a recoverable session failure can retry the session', async () => {
  let verified = false;
  let sessionAttempts = 0;
  const sessionSetup = async () => {
    sessionAttempts += 1;
    if (sessionAttempts === 1) throw new Error('temporary session failure');
  };

  verified = true;
  await retrySessionInitialization(sessionSetup, async () => {});

  assert.equal(verified, true);
  assert.equal(sessionAttempts, 2);
});
