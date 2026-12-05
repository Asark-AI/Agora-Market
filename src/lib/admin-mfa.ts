export function hasTotpSecondFactor(identity: { firebase?: unknown }) {
  const firebaseClaims = identity.firebase;
  return typeof firebaseClaims === 'object'
    && firebaseClaims !== null
    && 'sign_in_second_factor' in firebaseClaims
    && firebaseClaims.sign_in_second_factor === 'totp';
}
