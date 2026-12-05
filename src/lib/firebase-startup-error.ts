export type FirebaseStartupErrorCode =
  | 'configuration-missing'
  | 'configuration-invalid'
  | 'unsupported-browser'
  | 'network'
  | 'timeout'
  | 'auth-initialization'
  | 'firestore-initialization'
  | 'database-initialization'
  | 'storage-initialization'
  | 'initialization';

export interface FirebaseStartupFailure {
  code: FirebaseStartupErrorCode;
  message: string;
}

const USER_MESSAGES: Record<FirebaseStartupErrorCode, string> = {
  'configuration-missing': 'Agora is missing Firebase settings for this deployment. Please contact support.',
  'configuration-invalid': 'Agora has invalid Firebase settings. Please try again later.',
  'unsupported-browser': 'This browser cannot start Agora securely. Update your browser or try another one.',
  network: 'Could not reach Agora services. Check your connection and retry.',
  timeout: 'Firebase is taking too long to respond. Check your connection and retry.',
  'auth-initialization': 'Agora could not start sign-in services. Please retry.',
  'firestore-initialization': 'Agora could not start its marketplace data service. Please retry.',
  'database-initialization': 'Agora could not start a required marketplace service. Please retry.',
  'storage-initialization': 'Agora could not start file storage. Please retry.',
  initialization: 'Agora could not initialize Firebase. Please retry.',
};

export class FirebaseStartupError extends Error {
  readonly code: FirebaseStartupErrorCode;
  readonly diagnostic?: string;

  constructor(
    code: FirebaseStartupErrorCode,
    message: string,
    diagnostic?: string,
  ) {
    super(message);
    this.name = 'FirebaseStartupError';
    this.code = code;
    this.diagnostic = diagnostic;
  }
}

function getErrorDetails(error: unknown) {
  if (error instanceof Error) {
    const code = 'code' in error && typeof error.code === 'string' ? error.code : undefined;
    return { name: error.name, code, message: error.message };
  }
  return { name: 'UnknownError', code: undefined, message: String(error) };
}

export function sanitizeFirebaseDiagnostic(error: unknown): string {
  const details = getErrorDetails(error);
  const diagnostic = error instanceof FirebaseStartupError && error.diagnostic
    ? error.diagnostic
    : details.message;
  const safeMessage = diagnostic
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[redacted]')
    .replace(/([?&](?:key|token|access_token|auth)=)[^&#\s]+/gi, '$1[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/-----BEGIN [^-]+-----[\s\S]*?-----END [^-]+-----/g, '[redacted credential]');
  return `${details.name}${details.code ? ` (${details.code})` : ''}: ${safeMessage}`;
}

export function toFirebaseStartupFailure(
  error: unknown,
  fallbackCode: FirebaseStartupErrorCode = 'initialization',
): FirebaseStartupFailure {
  if (error instanceof FirebaseStartupError) {
    return { code: error.code, message: USER_MESSAGES[error.code] };
  }

  const { name, code, message } = getErrorDetails(error);
  const normalizedCode = (code || '').toLowerCase();
  const normalizedMessage = message.toLowerCase();
  const normalizedName = name.toLowerCase();

  let failureCode = fallbackCode;
  if (/auth\/invalid-api-key|api-key-not-valid/.test(normalizedCode)
    || /api key.*invalid|invalid.*api key/.test(normalizedMessage)) {
    failureCode = 'configuration-invalid';
  } else if (normalizedName === 'securityerror'
    || /indexeddb|localstorage|securityerror|operation-not-supported-in-this-environment/.test(normalizedCode)
    || /indexeddb|local storage.*unavailable|browser environment/.test(normalizedMessage)) {
    failureCode = 'unsupported-browser';
  } else if (/timeout|timed.out|deadline-exceeded/.test(`${normalizedCode} ${normalizedMessage}`)) {
    failureCode = 'timeout';
  } else if (/network|unavailable|connection/.test(`${normalizedCode} ${normalizedMessage}`)) {
    failureCode = 'network';
  } else if (normalizedCode.startsWith('auth/')) {
    failureCode = 'auth-initialization';
  } else if (normalizedCode.startsWith('firestore/')) {
    failureCode = 'firestore-initialization';
  } else if (normalizedCode.startsWith('database/')) {
    failureCode = 'database-initialization';
  } else if (normalizedCode.startsWith('storage/')) {
    failureCode = 'storage-initialization';
  }

  return { code: failureCode, message: USER_MESSAGES[failureCode] };
}

export function logFirebaseStartupDiagnostic(error: unknown, stage: string): void {
  if (process.env.NODE_ENV !== 'development') return;
  console.warn('[Firebase startup]', {
    stage,
    failure: toFirebaseStartupFailure(error).code,
    diagnostic: sanitizeFirebaseDiagnostic(error),
  });
}
