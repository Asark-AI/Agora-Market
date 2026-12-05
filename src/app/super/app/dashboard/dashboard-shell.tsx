'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/app/super/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuPortal,
} from '@/app/super/components/ui/dropdown-menu';
import { LogOut, User, Settings, LayoutGrid, BarChart, MessageCircle, CreditCard, Users as UsersIcon, Building, ShoppingCart, Megaphone, FileText, Gift, Bot, Target, Eye, PenSquare, Link as LinkIcon, Star, Mic, History, FileCheck2, Flag, Sparkles, Bike, ShieldCheck, ChevronDown } from 'lucide-react';
import { Logo } from '@/app/super/components/icons';
import { appConfig } from '@/app/super/lib/config';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { MobileNav } from '@/app/super/components/mobile-nav';
import { useAuth, useUser } from '@/app/super/firebase';
import { useEffect, useState } from 'react';

const dashboardPath = '/super/app/dashboard';

const navItems = [
  { href: dashboardPath, label: 'Dashboard', icon: LayoutGrid },
  { href: `${dashboardPath}/activity`, label: 'Activity', icon: History },
  { href: `${dashboardPath}?view=users`, label: 'Users', icon: UsersIcon },
  { href: `${dashboardPath}?view=sellers`, label: 'Sellers', icon: Building },
  { href: `${dashboardPath}?view=products`, label: 'Products', icon: ShoppingCart },
  { href: `${dashboardPath}?view=applications`, label: 'Applications', icon: FileCheck2 },
  { href: `${dashboardPath}/riders`, label: 'Rider Management', icon: Bike },
  { href: `${dashboardPath}?view=reports`, label: 'Reports', icon: Flag },
  { href: `${dashboardPath}?view=solutions`, label: 'Solutions', icon: Sparkles },
  {
    href: `${dashboardPath}/marketing`,
    label: 'Marketing',
    icon: Megaphone,
    subItems: [
      { href: `${dashboardPath}/marketing/campaigns`, label: 'Campaigns', icon: Megaphone },
      { href: `${dashboardPath}/marketing/promotions`, label: 'Promotions', icon: Gift },
      { href: `${dashboardPath}/marketing/automations`, label: 'Automations', icon: Bot },
      { href: `${dashboardPath}/marketing/email-manager`, label: 'Email Manager', icon: FileText },
      { href: `${dashboardPath}/marketing/social-planner`, label: 'Social Planner', icon: PenSquare },
      { href: `${dashboardPath}/marketing/influencers`, label: 'Influencers', icon: Star },
      { href: `${dashboardPath}/marketing/ad-manager`, label: 'Ad Manager', icon: Target },
      { href: `${dashboardPath}/marketing/competitor-monitoring`, label: 'Competitor Watch', icon: Eye },
      { href: `${dashboardPath}/marketing/asset-library`, label: 'Asset Library', icon: LinkIcon },
      { href: `${dashboardPath}/marketing/seo-blog`, label: 'SEO & Blog', icon: Mic },
    ],
  },
  { href: `${dashboardPath}/analytics`, label: 'Analytics', icon: BarChart },
  { href: `${dashboardPath}/customer-service`, label: 'Customer Service', icon: MessageCircle },
  { href: `${dashboardPath}/finance`, label: 'Finance', icon: CreditCard },
];

const mainSettingsItems = [
  { href: `${dashboardPath}/settings`, label: 'General', icon: Settings },
  { href: `${dashboardPath}/settings/staff`, label: 'Staff Management', icon: UsersIcon },
  { href: `${dashboardPath}/resources`, label: 'Resources', icon: FileText },
];

function AdminShellLoading() {
  return (
    <div className="admin-workspace dark min-h-screen w-full" role="status" aria-busy="true">
      <span className="sr-only">Verifying secure admin access...</span>
      <aside className="admin-sidebar" aria-hidden="true">
        <div className="admin-brand">
          <div className="h-10 w-10 animate-pulse rounded-xl bg-white/10" />
          <div className="space-y-2">
            <div className="h-3 w-24 animate-pulse rounded bg-white/10" />
            <div className="h-2 w-16 animate-pulse rounded bg-white/5" />
          </div>
        </div>
        <div className="admin-sidebar-nav space-y-3">
          <div className="mb-5 h-2 w-20 animate-pulse rounded bg-white/5" />
          {Array.from({ length: 10 }).map((_, index) => (
            <div key={index} className="h-10 animate-pulse rounded-xl bg-white/5" />
          ))}
        </div>
      </aside>
      <div className="admin-main-frame">
        <header className="admin-topbar" aria-hidden="true">
          <div className="h-3 w-44 animate-pulse rounded bg-white/10" />
          <div className="h-10 w-10 animate-pulse rounded-full bg-white/10" />
        </header>
        <main className="admin-content space-y-8" aria-hidden="true">
          <div className="space-y-3">
            <div className="h-8 w-64 max-w-full animate-pulse rounded bg-white/10" />
            <div className="h-4 w-96 max-w-full animate-pulse rounded bg-white/5" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-32 animate-pulse rounded-2xl border border-white/5 bg-white/[0.03]" />
            ))}
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <div className="h-80 animate-pulse rounded-2xl border border-white/5 bg-white/[0.03]" />
            <div className="h-80 animate-pulse rounded-2xl border border-white/5 bg-white/[0.03]" />
          </div>
        </main>
      </div>
    </div>
  );
}

export function SuperDashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, loading } = useUser();
  const auth = useAuth();
  const [verifiedAdminUid, setVerifiedAdminUid] = useState<string | null>(null);
  const [accessCheckFailed, setAccessCheckFailed] = useState(false);
  const [verificationAttempt, setVerificationAttempt] = useState(0);

  useEffect(() => {
    if (loading) return;

    let active = true;
    setVerifiedAdminUid(null);
    setAccessCheckFailed(false);

    if (!user) {
      router.replace('/admin/sign-in');
      return () => {
        active = false;
      };
    }

    void user.getIdTokenResult().then(async ({ claims }) => {
      if (!active) return;
      if (claims.role === 'super_admin' && claims.email_verified === true) {
        setVerifiedAdminUid(user.uid);
        return;
      }

      const response = await fetch('/api/admin/auth/session', {
        method: 'DELETE',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('Could not clear the unverified admin session.');
      await auth.signOut();
      router.replace('/admin/sign-in');
    }).catch((error: unknown) => {
      if (!active) return;
      console.error('Unable to verify Super Admin client access.', error);
      setAccessCheckFailed(true);
    });

    return () => {
      active = false;
    };
  }, [auth, loading, user, router, verificationAttempt]);

  const handleLogout = async () => {
    await auth.signOut();
    await fetch('/api/admin/auth/session', { method: 'DELETE' });
    router.replace('/admin/sign-in');
  };

  if (accessCheckFailed && user) {
    return (
      <div className="admin-workspace dark flex h-screen flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <p role="alert">Could not verify Super Admin access. No dashboard data was loaded.</p>
        <button
          type="button"
          className="rounded-md border px-3 py-2 text-foreground"
          onClick={() => setVerificationAttempt((attempt) => attempt + 1)}
        >
          Retry
        </button>
      </div>
    );
  }

  if (loading || !user || verifiedAdminUid !== user.uid) {
    return <AdminShellLoading />;
  }

  const isMarketingPage = pathname.startsWith(`${dashboardPath}/marketing`);
  const isNavItemActive = (href: string) => {
    if (href === dashboardPath) {
      return pathname === dashboardPath && (!searchParams.get('view') || searchParams.get('view') === 'overview');
    }
    if (href.startsWith(`${dashboardPath}?view=`)) {
      const itemView = new URL(href, 'http://localhost').searchParams.get('view');
      return pathname === dashboardPath && (searchParams.get('view') || 'overview') === itemView;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="admin-workspace dark min-h-screen w-full">
      <aside className="admin-sidebar">
        <Link className="admin-brand" href={dashboardPath} aria-label="Go to admin dashboard">
          <Logo className="h-10 w-10 shrink-0 text-foreground" />
          <span>
            <strong>{appConfig.siteName}</strong>
            <small>Control center</small>
          </span>
        </Link>
        <nav className="admin-sidebar-nav" aria-label="Admin workspace">
          <p className="admin-nav-caption">Workspace</p>
          {navItems.map((item) => (
            item.subItems ? (
              <DropdownMenu key={item.label}>
                <DropdownMenuTrigger asChild>
                  <button className={`admin-nav-link ${isMarketingPage ? 'is-active' : ''}`}>
                    <item.icon className="h-[18px] w-[18px]" />
                    <span>{item.label}</span>
                    <ChevronDown className="admin-nav-chevron h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="right" className="w-56">
                  {item.subItems.map((subItem) => (
                    <DropdownMenuItem key={subItem.label} asChild>
                      <Link
                        href={subItem.href}
                        prefetch={false}
                        onMouseEnter={() => router.prefetch(subItem.href)}
                        onFocus={() => router.prefetch(subItem.href)}
                      >
                        <subItem.icon className="mr-2 h-4 w-4" />
                        {subItem.label}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Link
                key={item.label}
                href={item.href}
                prefetch={false}
                onMouseEnter={() => router.prefetch(item.href)}
                onFocus={() => router.prefetch(item.href)}
                aria-current={isNavItemActive(item.href) ? 'page' : undefined}
                className={`admin-nav-link ${isNavItemActive(item.href) ? 'is-active' : ''}`}
              >
                <item.icon className="h-[18px] w-[18px]" />
                <span>{item.label}</span>
              </Link>
            )
          ))}
          <p className="admin-nav-caption admin-nav-caption-spaced">Configuration</p>
          {mainSettingsItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              prefetch={false}
              onMouseEnter={() => router.prefetch(item.href)}
              onFocus={() => router.prefetch(item.href)}
              aria-current={isNavItemActive(item.href) ? 'page' : undefined}
              className={`admin-nav-link ${isNavItemActive(item.href) ? 'is-active' : ''}`}
            >
              <item.icon className="h-[18px] w-[18px]" />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <span className="admin-status-dot" />
          <span><strong>Session protected</strong><small>Super Admin access</small></span>
          <ShieldCheck className="ml-auto h-4 w-4 text-amber-300" />
        </div>
      </aside>
      <div className="admin-main-frame">
        <header className="admin-topbar">
          <div className="flex min-w-0 items-center gap-3">
            <MobileNav navItems={navItems} />
            <div className="min-w-0">
              <p className="admin-topbar-kicker">AGORA · ADMINISTRATION</p>
              <p className="admin-topbar-title">Marketplace operations</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="admin-session-badge"><ShieldCheck className="h-4 w-4" /><span>Secure session</span></div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Avatar className="admin-user-avatar h-10 w-10 cursor-pointer">
                  {user.photoURL && <AvatarImage src={user.photoURL} alt={user.displayName || 'User'} />}
                  <AvatarFallback>{user.email?.substring(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{user.displayName || 'User'}</p>
                    <p className="text-xs leading-none text-muted-foreground">{user.email}</p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push(`${dashboardPath}/settings`)}>
                  <User className="mr-2 h-4 w-4" />
                  <span>Profile</span>
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Settings className="mr-2 h-4 w-4" />
                    <span>Settings</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuPortal>
                    <DropdownMenuSubContent>
                      {mainSettingsItems.map((item) => (
                        <DropdownMenuItem key={item.label} onClick={() => router.push(item.href)}>
                          <item.icon className="mr-2 h-4 w-4" />
                          {item.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuPortal>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout}>
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="admin-content container py-8">{children}</main>
      </div>
    </div>
  );
}
