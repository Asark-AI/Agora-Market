import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { PUBLIC_STOREFRONT_CACHE_TAG } from '@/lib/server/storefront-cache';
import { trustedAppOrigin } from '@/lib/server/trusted-app-origin';
import { verifyMarketplaceSession } from '@/lib/server/admin-auth';
import { AuthorizationError, requireSellerOwner } from '@/lib/server/authorization';
import { RateLimitError, enforceActorRateLimit } from '@/lib/server/rate-limit';

export async function POST(request: Request) {
  const origin = trustedAppOrigin(process.env.AGORA_APP_URL, process.env.NODE_ENV === 'production');
  if (!origin || request.headers.get('origin') !== origin) {
    return NextResponse.json({ error: 'This request origin is not allowed.' }, { status: 403 });
  }
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return NextResponse.json({ error: 'Request content type must be application/json.' }, { status: 415 });
  }

  const identity = await verifyMarketplaceSession();
  if (!identity) return NextResponse.json({ error: 'Authentication is required.' }, { status: 401 });

  const contentLength = Number(request.headers.get('content-length') || '0');
  if (contentLength > 2_048) return NextResponse.json({ error: 'Request body is too large.' }, { status: 413 });
  try {
    await enforceActorRateLimit({ scope: 'storefront-cache-revalidation', actorId: identity.uid, limit: 30, windowMs: 60_000 });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: error.message }, {
        status: 429,
        headers: { 'Retry-After': String(error.retryAfterSeconds), 'Cache-Control': 'no-store' },
      });
    }
    console.error('Unable to enforce storefront cache revalidation rate limit:', error);
    return NextResponse.json({ error: 'Storefront cache could not be refreshed.' }, { status: 500 });
  }

  const rawBody = await request.text();
  if (rawBody.length > 2_048) return NextResponse.json({ error: 'Request body is too large.' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  const sellerId = body && typeof body === 'object' && 'sellerId' in body && typeof body.sellerId === 'string'
    ? body.sellerId
    : '';
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(sellerId)) {
    return NextResponse.json({ error: 'Invalid seller ID.' }, { status: 400 });
  }

  try {
    await requireSellerOwner(identity, sellerId);
    revalidateTag(PUBLIC_STOREFRONT_CACHE_TAG);
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: 'Seller access is not authorized.' }, { status: 403 });
    }
    console.error('Storefront cache revalidation failed:', error);
    return NextResponse.json({ error: 'Storefront cache could not be refreshed.' }, { status: 500 });
  }
}