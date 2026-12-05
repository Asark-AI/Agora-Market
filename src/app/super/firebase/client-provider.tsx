'use client';

import React, { useEffect, useState, type ReactNode } from 'react';
import { FirebaseProvider } from '@/app/super/firebase/provider';
import { initializeFirebase } from '@/app/super/firebase';

interface FirebaseClientProviderProps {
  children: ReactNode;
}

type FirebaseServices = ReturnType<typeof initializeFirebase>;

type FirebaseInitializationState =
  | { status: 'loading' }
  | { status: 'ready'; services: FirebaseServices }
  | { status: 'missing-config' }
  | { status: 'error' };

export function FirebaseClientProvider({ children }: FirebaseClientProviderProps) {
  const [firebaseState, setFirebaseState] = useState<FirebaseInitializationState>({ status: 'loading' });

  useEffect(() => {
    try {
      setFirebaseState({ status: 'ready', services: initializeFirebase() });
    } catch (error) {
      if (error instanceof Error && error.message === 'Firebase is not configured.') {
        setFirebaseState({ status: 'missing-config' });
        return;
      }

      console.error('Firebase client initialization failed.', error);
      setFirebaseState({ status: 'error' });
    }
  }, []);

  if (firebaseState.status === 'loading') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <p role="status" aria-live="polite">Initializing Firebase services...</p>
      </main>
    );
  }

  if (firebaseState.status === 'missing-config') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <section role="alert" className="max-w-lg rounded-lg border bg-card p-6 text-card-foreground shadow-sm">
          <h1 className="text-lg font-semibold">Firebase configuration required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Set the NEXT_PUBLIC_FIREBASE_* values for this environment, matching the server-side Firebase project, then restart the app.
            Do not use production Firebase credentials for staging.
          </p>
        </section>
      </main>
    );
  }

  if (firebaseState.status === 'error') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <section role="alert" className="max-w-lg rounded-lg border bg-card p-6 text-card-foreground shadow-sm">
          <h1 className="text-lg font-semibold">Firebase initialization failed</h1>
          <p className="mt-2 text-sm text-muted-foreground">Reload the page. If the problem continues, contact support.</p>
        </section>
      </main>
    );
  }

  return (
    <FirebaseProvider
      firebaseApp={firebaseState.services.firebaseApp}
      auth={firebaseState.services.auth}
      firestore={firebaseState.services.firestore}
    >
      {children}
    </FirebaseProvider>
  );
}
