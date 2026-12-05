export const LOCAL_FIREBASE_EMULATOR_PROJECT_ID = 'demo-agora-local';

export function shouldUseLocalFirebaseEmulators(environment: {
  NODE_ENV?: string;
  NEXT_PUBLIC_USE_FIREBASE_EMULATORS?: string;
}) {
  return environment.NODE_ENV === 'development'
    && environment.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true';
}
