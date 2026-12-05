import 'server-only';

import { applicationDefault, cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getDatabase, getDatabaseWithUrl, type Database } from 'firebase-admin/database';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  LOCAL_FIREBASE_EMULATOR_PROJECT_ID,
  shouldUseLocalFirebaseEmulators,
} from '@/lib/firebase-emulator-config';

let adminApp: App | null = null;

function getAdminApp() {
  if (adminApp) return adminApp;
  const useLocalFirebaseEmulators = shouldUseLocalFirebaseEmulators({
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS: process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS,
  });
  if (useLocalFirebaseEmulators) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
    process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8082';
    process.env.FIREBASE_STORAGE_EMULATOR_HOST ||= '127.0.0.1:9199';
  }

  const existingApp = getApps()[0];
  if (existingApp) {
    adminApp = existingApp;
    return adminApp;
  }

  const projectId = useLocalFirebaseEmulators
    ? LOCAL_FIREBASE_EMULATOR_PROJECT_ID
    : process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  const storageBucket = process.env.FIREBASE_ADMIN_STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const databaseURL = useLocalFirebaseEmulators
    ? 'http://127.0.0.1:9000?ns=demo-agora-local'
    : process.env.FIREBASE_DATABASE_URL?.trim();
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (useLocalFirebaseEmulators) {
    adminApp = initializeApp({ projectId });
  } else if (clientEmail && privateKey && projectId) {
    adminApp = initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
      ...(storageBucket ? { storageBucket } : {}),
      ...(databaseURL ? { databaseURL } : {}),
    });
  } else {
    adminApp = initializeApp({
      credential: applicationDefault(),
      ...(projectId ? { projectId } : {}),
      ...(storageBucket ? { storageBucket } : {}),
      ...(databaseURL ? { databaseURL } : {}),
    });
  }

  return adminApp;
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp());
}

export function getAdminRealtimeDatabase(): Database {
  const useLocalFirebaseEmulators = shouldUseLocalFirebaseEmulators({
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS: process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS,
  });
  if (useLocalFirebaseEmulators) {
    process.env.FIREBASE_DATABASE_EMULATOR_HOST ||= '127.0.0.1:9000';
    return getDatabase(getAdminApp());
  }

  const databaseUrl = process.env.FIREBASE_DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('FIREBASE_DATABASE_URL is required for marketplace presence.');
  }
  const app = getAdminApp();
  const clientProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (clientProjectId && app.options.projectId && app.options.projectId !== clientProjectId) {
    throw new Error('Firebase Admin and client project IDs must match for marketplace presence.');
  }
  if (app.options.databaseURL !== databaseUrl) {
    throw new Error('FIREBASE_DATABASE_URL does not match the initialized Firebase Admin app.');
  }
  return databaseUrl ? getDatabaseWithUrl(databaseUrl, app) : getDatabase(app);
}
