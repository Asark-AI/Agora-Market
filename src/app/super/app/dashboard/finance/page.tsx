import { SuperAdminAnalytics } from '@/components/super-admin-analytics';

export default function FinancePage() {
  return (
    <div className="space-y-6">
      <aside className="rounded-xl border border-amber-200/15 bg-amber-300/[0.045] p-4 text-sm text-amber-50">
        <h1 className="font-semibold">Ledger-backed financial reporting</h1>
        <p className="mt-1 leading-6 text-slate-400">
          Marketplace order value is not recognized platform revenue or settled cash. Commission, delivery revenue, refunds, and seller payouts are shown only when posted GHS ledger entries exist; delivery document fee values are separately labeled as recorded fees, not revenue.
        </p>
      </aside>
      <SuperAdminAnalytics initialSection="financial" />
    </div>
  );
}
