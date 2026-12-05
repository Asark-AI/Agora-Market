
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, initializeFirestore, type Firestore } from "firebase/firestore";
import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';
import {
  FirebaseStartupError,
  logFirebaseStartupDiagnostic,
  sanitizeFirebaseDiagnostic,
  toFirebaseStartupFailure,
  type FirebaseStartupErrorCode,
} from '@/lib/firebase-startup-error';
import {
  LOCAL_FIREBASE_EMULATOR_PROJECT_ID,
  shouldUseLocalFirebaseEmulators,
} from '@/lib/firebase-emulator-config';

const useLocalFirebaseEmulators = shouldUseLocalFirebaseEmulators({
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_USE_FIREBASE_EMULATORS: process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS,
});

const getFirebaseEnvValue = (value: string | undefined, fallback: string) => {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  return fallback;
};

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: getFirebaseEnvValue(process.env.NEXT_PUBLIC_FIREBASE_API_KEY, ''),
  authDomain: getFirebaseEnvValue(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, ''),
  projectId: useLocalFirebaseEmulators
    ? LOCAL_FIREBASE_EMULATOR_PROJECT_ID
    : getFirebaseEnvValue(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, ''),
  storageBucket: getFirebaseEnvValue(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET, ''),
  messagingSenderId: getFirebaseEnvValue(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID, ''),
  appId: getFirebaseEnvValue(process.env.NEXT_PUBLIC_FIREBASE_APP_ID, ''),
  measurementId: getFirebaseEnvValue(process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID, ''),
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;
let database: Database | null = null;

const requiredFirebaseConfig: Array<[string, string]> = [
  ['NEXT_PUBLIC_FIREBASE_API_KEY', firebaseConfig.apiKey],
  ['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', firebaseConfig.authDomain],
  ['NEXT_PUBLIC_FIREBASE_PROJECT_ID', firebaseConfig.projectId],
  ['NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', firebaseConfig.storageBucket],
  ['NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', firebaseConfig.messagingSenderId],
  ['NEXT_PUBLIC_FIREBASE_APP_ID', firebaseConfig.appId],
];

function createStartupError(error: unknown, fallbackCode: FirebaseStartupErrorCode): FirebaseStartupError {
  if (error instanceof FirebaseStartupError) return error;
  const failure = toFirebaseStartupFailure(error, fallbackCode);
  return new FirebaseStartupError(failure.code, failure.message, sanitizeFirebaseDiagnostic(error));
}

function initializeService<T>(
  stage: FirebaseStartupErrorCode,
  initialize: () => T,
): T {
  try {
    return initialize();
  } catch (error) {
    throw createStartupError(error, stage);
  }
}

export function initializeFirebase() {
  const missingConfig = requiredFirebaseConfig
    .filter(([, value]) => value.length === 0)
    .map(([name]) => name);
  if (missingConfig.length > 0) {
    throw new FirebaseStartupError(
      'configuration-missing',
      'Firebase client configuration is incomplete.',
      `Missing configuration names: ${missingConfig.join(', ')}`,
    );
  }
  if (!firebaseConfig.apiKey.startsWith('AIza')) {
    throw new FirebaseStartupError(
      'configuration-invalid',
      'Firebase API key format is invalid.',
      'NEXT_PUBLIC_FIREBASE_API_KEY has an invalid format.',
    );
  }

  const defaultApp = getApps().find((candidate) => candidate.name === '[DEFAULT]');
  if (
    defaultApp
    && (defaultApp.options.projectId !== firebaseConfig.projectId
      || defaultApp.options.apiKey !== firebaseConfig.apiKey)
  ) {
    throw new FirebaseStartupError(
      'configuration-invalid',
      'A different Firebase project is already initialized in this browser.',
      'The existing default Firebase app does not match the configured project.',
    );
  }

  const firebaseApp = app ?? defaultApp ?? initializeService('initialization', () => initializeApp(firebaseConfig));
  app = firebaseApp;
  const firebaseAuth = auth ?? initializeService('auth-initialization', () => getAuth(firebaseApp));
  auth = firebaseAuth;
  const firestore = db ?? initializeService('firestore-initialization', () => initializeFirestore(firebaseApp, {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  }));
  db = firestore;
  const firebaseStorage = storage ?? initializeService('storage-initialization', () => getStorage(firebaseApp));
  storage = firebaseStorage;

  const databaseUrl = getFirebaseEnvValue(process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL, '');
  if (!database && (useLocalFirebaseEmulators || databaseUrl)) {
    database = initializeService('database-initialization', () => (
      useLocalFirebaseEmulators ? getDatabase(firebaseApp) : getDatabase(firebaseApp, databaseUrl)
    ));
  }

  if (useLocalFirebaseEmulators && typeof window !== 'undefined') {
    type EmulatorConnectionState = {
      auth: boolean;
      firestore: boolean;
      storage: boolean;
      database: boolean;
    };
    const emulatorGlobal = globalThis as typeof globalThis & {
      __agoraLocalFirebaseEmulatorsConnected?: boolean | EmulatorConnectionState;
    };
    const previousState = emulatorGlobal.__agoraLocalFirebaseEmulatorsConnected;
    const connections: EmulatorConnectionState = typeof previousState === 'object' && previousState
      ? previousState
      : {
          auth: previousState === true,
          firestore: previousState === true,
          storage: previousState === true,
          database: previousState === true,
        };
    emulatorGlobal.__agoraLocalFirebaseEmulatorsConnected = connections;

    if (!connections.auth) {
      connectAuthEmulator(firebaseAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connections.auth = true;
    }
    if (!connections.firestore) {
      connectFirestoreEmulator(firestore, '127.0.0.1', 8082);
      connections.firestore = true;
    }
    if (!connections.storage) {
      connectStorageEmulator(firebaseStorage, '127.0.0.1', 9199);
      connections.storage = true;
    }
    if (database && !connections.database) {
      connectDatabaseEmulator(database, '127.0.0.1', 9000);
      connections.database = true;
    }
  }
}

if (typeof window !== 'undefined') {
  try {
    initializeFirebase();
  } catch (error) {
    logFirebaseStartupDiagnostic(error, 'client initialization');
  }
}

export { app, auth, db, database, storage };
