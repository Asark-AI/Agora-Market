
import type { ReactNode } from 'react';
import { requireSuperAdmin } from '@/lib/server/admin-auth';
import AdminMfaGate from '@/components/admin-mfa-gate';
import { SuperDashboardShell } from './dashboard-shell';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await requireSuperAdmin();
  return (
    <AdminMfaGate mode="workspace">
      <SuperDashboardShell>{children}</SuperDashboardShell>
    </AdminMfaGate>
  );
}
