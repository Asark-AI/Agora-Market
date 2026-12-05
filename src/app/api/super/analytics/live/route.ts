import { NextResponse } from 'next/server';
import { verifySuperAdminSession } from '@/lib/server/admin-auth';
import { getAdminRealtimeDatabase } from '@/lib/firebase-admin';
import {
  buildLivePresenceSnapshot,
  MARKETPLACE_PRESENCE_ACTIVE_MS,
  MARKETPLACE_PRESENCE_MAX_RESULTS,
} from '@/lib/marketplace-presence';

export const dynamic = 'force-dynamic';

export async function GET() {
  const identity = await verifySuperAdminSession();
  if (!identity) {
    return NextResponse.json({ error: 'Super Admin access is required.' }, {
      status: 401,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  const isLocalEmulator = process.env.NODE_ENV === 'development'
    && process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true';
  const clientDatabaseUrl = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL?.trim();
  const serverDatabaseUrl = process.env.FIREBASE_DATABASE_URL?.trim();
  if (!isLocalEmulator && (!clientDatabaseUrl || !serverDatabaseUrl || clientDatabaseUrl !== serverDatabaseUrl)) {
    return NextResponse.json({ error: 'Live presence is not configured. Set NEXT_PUBLIC_FIREBASE_DATABASE_URL and FIREBASE_DATABASE_URL to the same database URL, then deploy database.rules.json.' }, {
      status: 503,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  try {
    const now = Date.now();
    const presenceRef = getAdminRealtimeDatabase().ref('marketplaceTelemetry/presence');
    const cutoff = now - MARKETPLACE_PRESENCE_ACTIVE_MS;
    const staleSnapshot = await presenceRef
      .orderByChild('lastSeen')
      .endAt(cutoff)
      .limitToFirst(100)
      .get();
    const staleRemovals: Array<Promise<void>> = [];
    staleSnapshot.forEach((child) => {
      staleRemovals.push(child.ref.remove());
    });
    await Promise.all(staleRemovals);

    const snapshot = await presenceRef
      .orderByChild('lastSeen')
      .startAt(cutoff - 5_000)
      .limitToFirst(MARKETPLACE_PRESENCE_MAX_RESULTS + 1)
      .get();
    const result = buildLivePresenceSnapshot(snapshot.val(), now, MARKETPLACE_PRESENCE_MAX_RESULTS);

    return NextResponse.json({
      generatedAt: new Date(now).toISOString(),
      activeMembers: result.sessions.length,
      activePageCategories: new Set(result.sessions.map((session) => session.page)).size,
      sessions: result.sessions,
      truncated: result.truncated || snapshot.numChildren() > MARKETPLACE_PRESENCE_MAX_RESULTS,
      activeWindowSeconds: MARKETPLACE_PRESENCE_ACTIVE_MS / 1_000,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown Realtime Database error';
    if (message.includes('FIREBASE_DATABASE_URL is required') || message.includes('project IDs must match')) {
      return NextResponse.json({ error: 'Live presence is not configured. Set FIREBASE_DATABASE_URL and NEXT_PUBLIC_FIREBASE_DATABASE_URL, then deploy database.rules.json.' }, {
        status: 503,
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    console.error('Unable to load Super Admin live presence:', error);
    return NextResponse.json({ error: 'Live presence could not be loaded. Check the Realtime Database configuration and connection.' }, {
      status: 503,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }
}
