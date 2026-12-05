import Link from 'next/link';
import { getAdminAnalyticsOrderRows } from '@/app/super/data-actions';
import { normalizeAdminAnalyticsFilters, type AdminAnalyticsPeriod } from '@/lib/admin-analytics';

const periods: Array<{ value: AdminAnalyticsPeriod; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'previousMonth', label: 'Previous month' },
  { value: 'thisYear', label: 'This year' },
  { value: '12m', label: '12 months' },
  { value: 'custom', label: 'Custom range' },
];

const currency = new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS', maximumFractionDigits: 2 });
const number = new Intl.NumberFormat('en-GH');

function isPeriod(value: string | undefined): value is AdminAnalyticsPeriod {
  return periods.some((item) => item.value === value);
}

export default async function AnalyticsOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const period = isPeriod(params.period) ? params.period : '30d';
  const filters = normalizeAdminAnalyticsFilters(period, {
    startDate: params.startDate,
    endDate: params.endDate,
    sellerId: params.sellerId,
    category: params.category,
    productId: params.productId,
    region: params.region,
    orderStatus: params.orderStatus,
    paymentStatus: params.paymentStatus,
    deliveryStatus: params.deliveryStatus,
    paymentMethod: params.paymentMethod,
    granularity: params.granularity as 'day' | 'week' | 'month' | undefined,
  });
  const report = await getAdminAnalyticsOrderRows(period, filters);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-200">Analytics drill-down</p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Marketplace order records</h1>
          <p className="mt-2 text-sm text-slate-400">Limited record view for sales validation. Buyer identities and delivery addresses are not displayed.</p>
        </div>
        <Link href="/super/app/dashboard/analytics" className="text-sm font-medium text-amber-200 hover:text-amber-100">← Back to analytics</Link>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-white/10 bg-black/20 p-1" aria-label="Order record date range">
          {periods.map((item) => (
            <Link
              key={item.value}
              href={`/super/app/dashboard/orders?${new URLSearchParams({
                ...Object.fromEntries(Object.entries(params).filter(([key, value]) => key !== 'period' && typeof value === 'string')),
                period: item.value,
              }).toString()}`}
              aria-current={period === item.value ? 'page' : undefined}
              className={`rounded-lg px-3 py-2 text-xs ${period === item.value ? 'bg-amber-300 text-slate-950' : 'text-slate-400 hover:bg-white/10 hover:text-white'}`}
            >
              {item.label}
            </Link>
          ))}
        </div>
        <span className="text-xs text-slate-500">{number.format(report.scanned)} records scanned · showing up to {number.format(report.rows.length)}</span>
      </div>

      {report.truncated && (
        <p role="status" className="rounded-xl border border-amber-200/20 bg-amber-300/[0.06] p-4 text-sm text-amber-100">
          The safe scan limit was reached. This drill-down is a partial record sample; refer to the analytics coverage warning before using it for reconciliation.
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/45">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="bg-white/[0.035] text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Marketplace order</th>
              <th className="px-4 py-3 font-medium">Seller record</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium">Order status</th>
              <th className="px-4 py-3 font-medium">Fulfilment</th>
              <th className="px-4 py-3 font-medium">Payment method</th>
              <th className="px-4 py-3 text-right font-medium">Order value</th>
              <th className="px-4 py-3 text-right font-medium">Line items</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {report.rows.map((row) => (
              <tr key={`${row.sellerId}/${row.id}`} className="text-slate-300">
                <td className="px-4 py-3 font-medium text-white">{row.marketplaceOrderId}</td>
                <td className="px-4 py-3">
                  <Link href={`/super/app/dashboard?view=sellers&search=${encodeURIComponent(row.sellerId)}`} className="text-amber-200 hover:text-amber-100">{row.sellerId || 'Unknown'}</Link>
                </td>
                <td className="px-4 py-3">{row.occurredAt ? new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.occurredAt)) : '—'}</td>
                <td className="px-4 py-3 capitalize">{row.status.replaceAll('_', ' ')}</td>
                <td className="px-4 py-3 capitalize">{row.fulfillmentStatus.replaceAll('_', ' ')}</td>
                <td className="px-4 py-3 capitalize">{row.paymentMethod.replaceAll('_', ' ')}</td>
                <td className="px-4 py-3 text-right tabular-nums">{row.totalMinor === null ? '—' : currency.format(row.totalMinor / 100)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{number.format(row.itemCount)}</td>
              </tr>
            ))}
            {!report.rows.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No orders were recorded in this period.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
