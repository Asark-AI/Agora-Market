export type EmailOtpChallengeState = 'pending' | 'expired' | 'locked' | 'invalid';

export function getEmailOtpChallengeState(
  status: unknown,
  expiresAtMs: number | null,
  now: number,
): EmailOtpChallengeState {
  if (status === 'locked') return 'locked';
  if (status !== 'pending' || expiresAtMs === null || !Number.isFinite(expiresAtMs)) {
    return 'invalid';
  }
  return expiresAtMs <= now ? 'expired' : 'pending';
}
