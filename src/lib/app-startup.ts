import type { FirebaseStartupErrorCode, FirebaseStartupFailure } from '@/lib/firebase-startup-error';

export type StartupStage = 'preparing' | 'connecting' | 'restoring' | 'ready' | 'error';

export interface StartupProgressState {
  startupProgress: number;
  startupStage: StartupStage;
  startupError: string | null;
  startupErrorCode: FirebaseStartupErrorCode | null;
}

export type StartupMilestone =
  | 'firebase-ready'
  | 'auth-listener-ready'
  | 'auth-state-restored'
  | 'token-restored'
  | 'profile-loaded'
  | 'seller-resolved'
  | 'complete';

export const INITIAL_STARTUP_PROGRESS: StartupProgressState = {
  startupProgress: 0,
  startupStage: 'preparing',
  startupError: null,
  startupErrorCode: null,
};

const STARTUP_GATED_ROUTES = [
  '/profile',
  '/seller-signup',
  '/dashboard',
  '/super/app/dashboard',
  '/admin/mfa-setup',
];

export function shouldShowGlobalStartupSplash(pathname: string) {
  return STARTUP_GATED_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

const MILESTONE_PROGRESS: Record<StartupMilestone, number> = {
  'firebase-ready': 20,
  'auth-listener-ready': 35,
  'auth-state-restored': 60,
  'token-restored': 70,
  'profile-loaded': 80,
  'seller-resolved': 95,
  complete: 100,
};

function stageForMilestone(milestone: StartupMilestone): StartupStage {
  if (milestone === 'firebase-ready' || milestone === 'auth-listener-ready') return 'connecting';
  if (milestone === 'complete') return 'ready';
  return 'restoring';
}

export function advanceStartup(
  state: StartupProgressState,
  milestone: StartupMilestone,
): StartupProgressState {
  if (state.startupStage === 'error' || state.startupStage === 'ready') return state;
  return {
    startupProgress: Math.max(state.startupProgress, MILESTONE_PROGRESS[milestone]),
    startupStage: stageForMilestone(milestone),
    startupError: null,
    startupErrorCode: null,
  };
}

export function failStartup(
  state: StartupProgressState,
  failure: FirebaseStartupFailure,
): StartupProgressState {
  return {
    ...state,
    startupStage: 'error',
    startupError: failure.message,
    startupErrorCode: failure.code,
  };
}

export function startupMessage(stage: StartupStage): string {
  switch (stage) {
    case 'preparing':
      return 'Preparing your experience...';
    case 'connecting':
      return 'Connecting to Agora...';
    case 'restoring':
      return 'Restoring your session...';
    case 'ready':
      return 'Almost ready...';
    case 'error':
      return 'Agora could not finish loading.';
  }
}
