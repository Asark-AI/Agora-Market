'use client';

import { useAuth } from '@/hooks/use-auth';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { DashboardNav } from '@/components/dashboard-nav';
import { DashboardHeader } from '@/components/dashboard-header';
import { PageLoading } from '@/components/agora-loading';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { LayoutDashboard, Package, ShoppingCart, MoreHorizontal } from 'lucide-react';

const AppTour = dynamic(() => import('@/components/app-tour').then((mod) => mod.AppTour), {
  ssr: false,
  loading: () => null,
});

export default function AppDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, firebaseUser, seller, loading, initDashboardListeners, clearListeners } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [authWaitExpired, setAuthWaitExpired] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sessionStatus, setSessionStatus] = useState<'checking' | 'ready' | 'unverified' | 'error'>('checking');
  const [sessionCheckAttempt, setSessionCheckAttempt] = useState(0);

  useEffect(() => {
    if (!loading) {
      setAuthWaitExpired(false);
      return;
    }

    const timeout = window.setTimeout(() => setAuthWaitExpired(true), 15_000);
    return () => window.clearTimeout(timeout);
  }, [loading]);

  useEffect(() => {
    if (loading) return;

    if (!user || !firebaseUser) {
      router.replace('/sign-in');
      return;
    }

    let active = true;
    setSessionStatus('checking');

    let sessionTimedOut = false;
    const abortController = new AbortController();
    const timeoutId = window.setTimeout(() => {
      sessionTimedOut = true;
      abortController.abort();
      if (active) setSessionStatus('error');
    }, 15_000);

    const checkSession = async () => {
      try {
        await firebaseUser.reload();
        if (!active || sessionTimedOut) return;
        const idToken = await firebaseUser.getIdToken(true);
        if (!active || sessionTimedOut) return;
        const response = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` },
          signal: abortController.signal,
        });
        if (!active || sessionTimedOut) return;
        const responseBody: unknown = await response.json().catch(() => null);
        if (!active || sessionTimedOut) return;
        const sessionResult = responseBody && typeof responseBody === 'object'
          ? responseBody as Record<string, unknown>
          : {};

        if (!response.ok) {
          if (sessionResult.code === 'email_not_verified') {
            if (active) setSessionStatus('unverified');
            return;
          }
          if (sessionResult.code === 'not_allowed') {
            if (active) router.replace('/admin/sign-in');
            return;
          }
          throw new Error('Secure session could not be confirmed.');
        }

        if (sessionResult.ok !== true) {
          throw new Error('Secure session initialization was not confirmed.');
        }
        if (active) setSessionStatus('ready');
      } catch (error) {
        if (!active || sessionTimedOut) return;
        console.error('Seller dashboard session check failed.', {
          name: error instanceof Error ? error.name : 'UnknownError',
          code: typeof error === 'object' && error && 'code' in error
            ? String(error.code)
            : undefined,
        });
        setSessionStatus('error');
      } finally {
        window.clearTimeout(timeoutId);
      }
    };

    void checkSession();
    return () => {
      active = false;
      abortController.abort();
      window.clearTimeout(timeoutId);
    };
  }, [user, firebaseUser, loading, router, sessionCheckAttempt]);

  useEffect(() => {
    if (sessionStatus === 'unverified' && firebaseUser) {
      router.replace(`/sign-up/verify?email=${encodeURIComponent(firebaseUser.email || user?.email || '')}&send=needed`);
    }

    if (sessionStatus === 'ready' && (!seller || !['approved', 'active'].includes(seller.status))) {
      router.replace('/seller-signup');
    }
  }, [sessionStatus, firebaseUser, seller, user, router]);

  useEffect(() => {
    if (seller && sessionStatus === 'ready') {
      initDashboardListeners();
    }
    
    return () => {
      clearListeners();
    };
  }, [seller, sessionStatus, initDashboardListeners, clearListeners]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.documentElement.dataset.sellerCenter = 'true';
    return () => {
      delete document.documentElement.dataset.sellerCenter;
    };
  }, []);

  if (loading && !authWaitExpired) {
    return <PageLoading label="Restoring your seller session" />;
  }

  if (loading) {
    return (
      <div role="alert" className="mx-auto grid min-h-[50svh] max-w-md content-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">Agora is taking longer than expected to restore your seller session.</p>
        <Button onClick={() => window.location.reload()}>Reload Agora</Button>
        <Button asChild variant="outline"><Link href="/sign-in">Go to sign in</Link></Button>
      </div>
    );
  }

  if (!user || !firebaseUser || sessionStatus === 'unverified') {
    return null;
  }

  if (sessionStatus === 'checking') {
    return <PageLoading label="Verifying your seller session" />;
  }

  if (sessionStatus === 'error') {
    return (
      <div role="alert" className="mx-auto grid min-h-[50svh] max-w-md content-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">Agora couldn&apos;t confirm your secure session. Check your connection and retry.</p>
        <Button onClick={() => setSessionCheckAttempt((attempt) => attempt + 1)}>Retry</Button>
        <Button asChild variant="outline"><Link href="/sign-in">Back to sign in</Link></Button>
      </div>
    );
  }

  if (!seller) {
    return <PageLoading label="Preparing your Seller Center" />;
  }

  const isActive = (href: string) => pathname === href;
  
  return (
    <SidebarProvider>
      <div className="seller-center-shell flex min-h-[100svh] w-full lg:h-[100dvh]">
        <DashboardNav mobileOpen={mobileNavOpen} onMobileOpenChange={setMobileNavOpen} />
        <div className="flex min-h-[100svh] flex-1 flex-col overflow-x-hidden lg:h-[100dvh]">
          <DashboardHeader
            title="Seller Center"
            onOpenMobileMenu={() => setMobileNavOpen(true)}
          />
          <div className="relative flex-1 overflow-y-auto">
            <main className="p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-6 lg:p-8">
              <SidebarInset>{children}</SidebarInset>
            </main>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav aria-label="Seller Center quick navigation" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-[#101316] md:hidden">
        <div className="grid grid-cols-4 gap-1 px-2 py-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <Link href="/dashboard" aria-current={isActive('/dashboard') ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center rounded-lg transition-colors hover:bg-accent ${isActive('/dashboard') ? 'bg-accent text-primary' : 'text-muted-foreground'}`} title="Overview">
            <LayoutDashboard className="mb-0.5 h-5 w-5" />
            <span className={`text-[11px] font-medium ${isActive('/dashboard') ? 'text-primary' : 'text-muted-foreground'}`}>Home</span>
          </Link>

          <Link href="/dashboard/products" aria-current={isActive('/dashboard/products') ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center rounded-lg transition-colors hover:bg-accent ${isActive('/dashboard/products') ? 'bg-accent text-primary' : 'text-muted-foreground'}`} title="Products">
            <Package className="mb-0.5 h-5 w-5" />
            <span className={`text-[11px] font-medium ${isActive('/dashboard/products') ? 'text-primary' : 'text-muted-foreground'}`}>Products</span>
          </Link>

          <Link href="/dashboard/orders" aria-current={isActive('/dashboard/orders') ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center rounded-lg transition-colors hover:bg-accent ${isActive('/dashboard/orders') ? 'bg-accent text-primary' : 'text-muted-foreground'}`} title="Orders">
            <ShoppingCart className="mb-0.5 h-5 w-5" />
            <span className={`text-[11px] font-medium ${isActive('/dashboard/orders') ? 'text-primary' : 'text-muted-foreground'}`}>Orders</span>
          </Link>

          <button type="button" onClick={() => setMobileNavOpen(true)} className="flex min-h-12 flex-col items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-primary" aria-label="Open more Seller Center navigation">
            <MoreHorizontal className="mb-0.5 h-5 w-5" />
            <span className="text-[11px] font-medium">More</span>
          </button>
        </div>
      </nav>

      <AppTour />
    </SidebarProvider>
  );
}
