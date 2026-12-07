'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getIdTokenResult } from 'firebase/auth';
import {
  get,
  onDisconnect,
  onValue,
  ref,
  serverTimestamp,
  set,
  type DatabaseReference,
} from 'firebase/database';
import { Check, LockKeyhole, X } from 'lucide-react';
import { database } from '@/lib/firebase';
import { getTrackedMarketplacePage } from '@/lib/marketplace-presence';
import { useAuthStore } from '@/hooks/use-auth';

type ConsentChoice = 'unknown' | 'allowed' | 'declined';

const consentStorageKey = (uid: string) => `agora-live-presence-consent-v1:${uid}`;
const heartbeatIntervalMs = 20_000;

export function MarketplacePresence() {
  const pathname = usePathname();
  const firebaseUser = useAuthStore((state) => state.firebaseUser);
  const [consent, setConsent] = useState<ConsentChoice>('unknown');
  const [claimsChecked, setClaimsChecked] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [claimsUid, setClaimsUid] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const currentPage = useRef<string | null>(null);
  const connectionRef = useRef<DatabaseReference | null>(null);
  const pageViewedAt = useRef(Date.now());
  const startedAt = useRef(Date.now());

  const marketplacePage = getTrackedMarketplacePage(pathname);
  currentPage.current = marketplacePage;

  useEffect(() => {
    let active = true;
    setClaimsChecked(false);
    setIsSuperAdmin(false);
    setClaimsUid(null);
    if (!firebaseUser || firebaseUser.isAnonymous) {
      setConsent('unknown');
      setClaimsChecked(true);
      return;
    }

    setConsent(localStorage.getItem(consentStorageKey(firebaseUser.uid)) === 'allowed'
      ? 'allowed'
      : localStorage.getItem(consentStorageKey(firebaseUser.uid)) === 'declined'
        ? 'declined'
        : 'unknown');

    void getIdTokenResult(firebaseUser, true).then((token) => {
      if (!active) return;
      setIsSuperAdmin(token.claims.role === 'super_admin' || token.claims.superAdmin === true);
      setClaimsUid(firebaseUser.uid);
      setClaimsChecked(true);
    }).catch((error: unknown) => {
      console.error('Unable to verify marketplace telemetry eligibility:', error);
      if (active) {
        setIsSuperAdmin(true);
        setClaimsUid(firebaseUser.uid);
        setClaimsChecked(true);
      }
    });

    return () => { active = false; };
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser || firebaseUser.isAnonymous) return;
    const key = consentStorageKey(firebaseUser.uid);
    const syncConsent = (event: StorageEvent) => {
      if (event.key !== key) return;
      setConsent(event.newValue === 'allowed' ? 'allowed' : event.newValue === 'declined' ? 'declined' : 'unknown');
    };
    window.addEventListener('storage', syncConsent);
    return () => window.removeEventListener('storage', syncConsent);
  }, [firebaseUser]);

  useEffect(() => {
    const clientDatabase = database;
    if (
      !clientDatabase
      || !firebaseUser
      || firebaseUser.isAnonymous
      || !claimsChecked
      || claimsUid !== firebaseUser.uid
      || isSuperAdmin
      || consent !== 'allowed'
      || !currentPage.current
    ) return;

    let active = true;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let presenceRef: DatabaseReference | null = null;
    const connectedRef = ref(clientDatabase, '.info/connected');
    const onConnectionChange = (connection: { val: () => unknown }) => {
      if (connection.val() !== true || !active) return;
      presenceRef = ref(clientDatabase, `marketplaceTelemetry/presence/${firebaseUser.uid}`);
      connectionRef.current = presenceRef;
      void (async () => {
        try {
          await onDisconnect(presenceRef!).remove();
          const previous = await get(presenceRef!);
          const previousStart = previous.child('startedAt').val();
          startedAt.current = typeof previousStart === 'number' && Number.isSafeInteger(previousStart)
            ? previousStart
            : Date.now();
          const writePresence = async () => {
            if (!active || !presenceRef || !currentPage.current) return;
            await set(presenceRef, {
              startedAt: startedAt.current,
              lastSeen: serverTimestamp(),
              pageViewedAt: pageViewedAt.current,
              page: currentPage.current,
            });
          };
          await writePresence();
          setTrackingError('');
          if (heartbeat) clearInterval(heartbeat);
          heartbeat = setInterval(() => {
            void writePresence().catch((error: unknown) => {
              console.error('Marketplace presence heartbeat failed:', error);
              setTrackingError('Live presence could not be updated. Check your connection.');
            });
          }, heartbeatIntervalMs);
        } catch (error) {
          console.error('Marketplace presence could not be started:', error);
          setTrackingError('Live presence could not be started. Check the Firebase configuration.');
        }
      })();
    };

    const stopListening = onValue(connectedRef, onConnectionChange);

    return () => {
      active = false;
      stopListening();
      if (heartbeat) clearInterval(heartbeat);
      if (connectionRef.current) {
        void set(connectionRef.current, null).catch((error: unknown) => {
          console.error('Marketplace presence cleanup failed:', error);
        });
        connectionRef.current = null;
      }
    };
  }, [consent, claimsChecked, claimsUid, firebaseUser, isSuperAdmin]);

  useEffect(() => {
    if (!database || !connectionRef.current) return;
    if (!marketplacePage) {
      void set(connectionRef.current, null).catch((error: unknown) => {
        console.error('Marketplace presence could not be cleared for a restricted route:', error);
      });
      return;
    }

    pageViewedAt.current = Date.now();
    void set(connectionRef.current, {
      startedAt: startedAt.current,
      lastSeen: serverTimestamp(),
      pageViewedAt: pageViewedAt.current,
      page: marketplacePage,
    }).catch((error: unknown) => {
      console.error('Marketplace page activity could not be recorded:', error);
      setTrackingError('Marketplace page activity could not be recorded.');
    });
  }, [pathname, marketplacePage]);

  const updateConsent = useCallback((choice: Exclude<ConsentChoice, 'unknown'>) => {
    if (!firebaseUser) return;
    localStorage.setItem(consentStorageKey(firebaseUser.uid), choice);
    setConsent(choice);
    setShowSettings(false);
    setTrackingError('');
  }, [firebaseUser]);

  if (
    !database
    || !firebaseUser
    || firebaseUser.isAnonymous
    || !claimsChecked
    || claimsUid !== firebaseUser.uid
    || isSuperAdmin
    || !marketplacePage
  ) return null;

  const showConsent = consent === 'unknown' || showSettings;
  return (
    <aside className={`fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-4 z-[70] max-w-[calc(100vw-2rem)] md:bottom-4 md:left-auto md:right-4 ${showConsent ? 'w-[min(24rem,calc(100vw-2rem))]' : 'w-auto'}`}>
      {showConsent ? (
        <section aria-label="Live presence privacy choice" className="rounded-2xl border border-amber-200/20 bg-[#090b10]/95 p-4 text-slate-200 shadow-2xl shadow-black/50 backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-amber-200" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white">Optional marketplace analytics</h2>
              <p className="mt-1 text-xs leading-5 text-slate-400">
                If enabled, Agora records a short-lived presence heartbeat and a broad page category for this signed-in account. This is linked to your account internally, visible only to authorized Super Admins, and excludes page query strings and personal details.
              </p>
              {trackingError && <p role="alert" className="mt-2 text-xs text-rose-300">{trackingError}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => updateConsent('allowed')} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-300 px-3 text-xs font-semibold text-slate-950 hover:bg-amber-200">
                  <Check className="size-3.5" /> Allow
                </button>
                <button type="button" onClick={() => updateConsent('declined')} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs text-slate-300 hover:bg-white/5">
                  <X className="size-3.5" /> Not now
                </button>
                {consent !== 'unknown' && <button type="button" onClick={() => setShowSettings(false)} className="h-8 px-2 text-xs text-slate-500 hover:text-white">Close</button>}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="flex max-w-[calc(100vw-2rem)] items-end gap-2">
          {trackingError && consent === 'allowed' && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-[#090b10]/95 px-3 py-2 text-[11px] leading-4 text-rose-200 shadow-xl backdrop-blur-xl">
              {trackingError}
            </p>
          )}
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="Privacy settings"
            title="Privacy settings"
            className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#090b10]/90 text-amber-200 shadow-xl backdrop-blur-xl transition hover:border-amber-200/40 hover:bg-[#141720]"
          >
            <LockKeyhole aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    </aside>
  );
}
