'use client';

import { useAuthStore } from '@/hooks/use-auth';
import { startupMessage } from '@/lib/app-startup';
import { useEffect, type TransitionEvent } from 'react';

interface AppSplashProps {
  ready: boolean;
  onDismiss: () => void;
}

export function AppSplash({ ready, onDismiss }: AppSplashProps) {
  const progress = useAuthStore((state) => state.startupProgress);
  const stage = useAuthStore((state) => state.startupStage);
  const error = useAuthStore((state) => state.startupError);
  const retry = useAuthStore((state) => state.init);

  const message = startupMessage(stage);

  useEffect(() => {
    if (ready && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onDismiss();
    }
  }, [onDismiss, ready]);

  const handleTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && event.propertyName === 'opacity' && ready) {
      onDismiss();
    }
  };

  return (
    <div
      className={`app-splash${ready ? ' app-splash-ready' : ''}`}
      aria-label="Agora startup"
      aria-busy={!ready && !error}
      aria-hidden={ready}
      onTransitionEnd={handleTransitionEnd}
    >
      <div className="app-splash-art-frame">
        <img
          className="app-splash-art"
          src="/agora-splash.png"
          alt=""
          draggable={false}
        />
        <div className="app-splash-overlays" aria-hidden="true">
          <span className="app-splash-glow app-splash-glow-one" />
          <span className="app-splash-glow app-splash-glow-two" />
          <span className="app-splash-particles" />
        </div>
        <div
          className="app-splash-progress"
          role="progressbar"
          aria-label="Agora startup progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span className="app-splash-progress-value" style={{ width: `${progress}%` }} />
        </div>
        <div className={`app-splash-message${error ? ' app-splash-message-error' : ''}`} role="status">
          <span>{message}</span>
          {error && <span className="app-splash-error-detail">{error}</span>}
        </div>
        {error && (
          <button type="button" className="app-splash-retry" onClick={retry}>
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
