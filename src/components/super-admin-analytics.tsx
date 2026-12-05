'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BadgeDollarSign,
  Bike,
  Boxes,
  ChartNoAxesCombined,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileWarning,
  RefreshCw,
  ShoppingBag,
  Store,
  Truck,
  Users,
  TrendingDown,
  TrendingUp,
  Minus,
  Info,
  Download,
  Wallet,
  Receipt,
  Radio,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getAdminAnalytics } from '@/app/super/data-actions';
import { ADMIN_ANALYTICS_RISK_RULES, type AdminAnalyticsFilters, type AdminAnalyticsPeriod, type AdminAnalyticsSnapshot } from '@/lib/admin-analytics';
import { SuperAdminLiveMonitor } from '@/components/super-admin-live-monitor';

const periods: { value: AdminAnalyticsPeriod; label: string }[] = [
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
const filterFields = [
  ['sellerId', 'Seller'],
  ['category', 'Category'],
  ['productId', 'Product'],
  ['region', 'Region'],
  ['orderStatus', 'Order status'],
  ['paymentStatus', 'Payment status'],
  ['deliveryStatus', 'Delivery status'],
  ['paymentMethod', 'Payment method'],
] as const;
type AnalyticsFilterField = (typeof filterFields)[number][0];
const AnalyticsComparisonContext = createContext(true);

const sections = [
  { id: 'overview', label: 'Executive Overview' },
  { id: 'live', label: 'Live Monitor', icon: Radio },
  { id: 'financial', label: 'Financial Intelligence' },
  { id: 'sales', label: 'Sales Intelligence' },
  { id: 'buyers', label: 'Buyer Intelligence' },
  { id: 'sellers', label: 'Seller Intelligence' },
  { id: 'products', label: 'Product Intelligence' },
  { id: 'delivery', label: 'Delivery Intelligence' },
  { id: 'health', label: 'Marketplace Health' },
  { id: 'risk', label: 'Risk Intelligence' },
  { id: 'reports', label: 'Reports Center' },
] as const;

const currency = new Intl.NumberFormat('en-GH', {
  style: 'currency',
  currency: 'GHS',
  maximumFractionDigits: 2,
});
const compactCurrency = new Intl.NumberFormat('en-GH', {
  style: 'currency',
  currency: 'GHS',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const number = new Intl.NumberFormat('en-GH');

function formatMoney(minor: number) {
  return currency.format(minor / 100);
}

function changeLabel(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 'No activity in either period' : 'New activity this period';
  const change = ((current - previous) / previous) * 100;
  const formatted = `${Math.abs(change).toFixed(1)}%`;
  return `${change > 0 ? '+' : change < 0 ? '-' : ''}${formatted} vs previous period`;
}

function AnalyticsLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading marketplace intelligence">
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-36 rounded-2xl bg-white/5" />)}
      </div>
      <div className="grid gap-4 2xl:grid-cols-[1.7fr_1fr]">
        <Skeleton className="h-[390px] rounded-2xl bg-white/5" />
        <Skeleton className="h-[390px] rounded-2xl bg-white/5" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl bg-white/5" />
        <Skeleton className="h-72 rounded-2xl bg-white/5" />
      </div>
    </div>
  );
}

function MetricCard({
  title,
  value,
  detail,
  icon: Icon,
  tone,
  tooltip,
  comparison,
}: {
  title: string;
  value: string;
  detail: string;
  icon: typeof Activity;
  tone: string;
  tooltip?: string;
  comparison?: { label: string; direction: 'up' | 'down' | 'flat'; favorable?: boolean };
}) {
  const comparisonEnabled = useContext(AnalyticsComparisonContext);
  const TrendIcon = comparison?.direction === 'up'
    ? TrendingUp
    : comparison?.direction === 'down'
      ? TrendingDown
      : Minus;
  const comparisonColor = comparison?.favorable === undefined
    ? 'text-slate-400'
    : comparison.favorable
      ? 'text-emerald-300'
      : 'text-rose-300';
  return (
    <article title={tooltip} className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.045] p-5 shadow-[0_18px_40px_-32px_rgba(0,0,0,0.9)]">
      <div className={`absolute -right-7 -top-8 size-24 rounded-full blur-2xl ${tone}`} />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium text-slate-400">
            {title}<Info className="size-3.5 text-slate-600" aria-hidden="true" />
          </p>
          <p className="mt-3 truncate text-2xl font-semibold tracking-tight text-white tabular-nums">{value}</p>
          {comparison && comparisonEnabled && (
            <p className={`mt-2 flex items-center gap-1 text-xs ${comparisonColor}`}>
              <TrendIcon className="size-3.5" />
              <span>{comparison.label}</span>
            </p>
          )}
          <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/15 bg-amber-300/[0.08] text-amber-200">
          <Icon className="size-5" />
        </span>
      </div>
    </article>
  );
}

function UnavailableCard({ title, explanation, icon: Icon }: {
  title: string;
  explanation: string;
  icon: typeof Activity;
}) {
  return (
    <MetricCard
      title={title}
      value="Not recorded"
      detail={explanation}
      tooltip={explanation}
      icon={Icon}
      tone="bg-slate-300/10"
    />
  );
}

function Panel({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description: string;
  icon: typeof Activity;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-slate-950/45 shadow-[0_20px_50px_-36px_rgba(0,0,0,0.9)]">
      <header className="flex items-start gap-3 border-b border-white/[0.07] px-5 py-4">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-300/[0.08] text-amber-200">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-100">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function ProgressList({
  items,
  empty,
  formatValue = (value) => number.format(value),
}: {
  items: Array<{ label: string; value: number; detail?: string }>;
  empty: string;
  formatValue?: (value: number) => string;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  if (!items.length) return <p className="px-5 py-8 text-sm text-slate-500">{empty}</p>;
  return (
    <div className="divide-y divide-white/[0.06] px-5">
      {items.map((item) => (
        <div key={item.label} className="py-3.5">
          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
            <span className="truncate capitalize text-slate-300">{item.label.replaceAll('_', ' ')}</span>
            <span className="shrink-0 text-right tabular-nums text-slate-400">
              {formatValue(item.value)}
              {item.detail && <span className="ml-2 text-xs text-slate-500">{item.detail}</span>}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-200" style={{ width: `${Math.min(100, item.value / max * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function compareValue(current: number, previous: number, inverseIsGood = false) {
  const label = changeLabel(current, previous);
  if (previous === 0) {
    return {
      label,
      direction: current === 0 ? 'flat' as const : 'up' as const,
      favorable: current === 0 ? undefined : !inverseIsGood,
    };
  }
  const delta = current - previous;
  return {
    label,
    direction: delta > 0 ? 'up' as const : delta < 0 ? 'down' as const : 'flat' as const,
    favorable: delta === 0 ? undefined : inverseIsGood ? delta < 0 : delta > 0,
  };
}

export function SuperAdminAnalytics({ initialSection = 'overview' }: {
  initialSection?: (typeof sections)[number]['id'];
}) {
  const [period, setPeriod] = useState<AdminAnalyticsPeriod>('30d');
  const [section, setSection] = useState<(typeof sections)[number]['id']>(initialSection);
  const [sellerSearch, setSellerSearch] = useState('');
  const [sellerSort, setSellerSort] = useState<'gmvMinor' | 'orders' | 'commissionMinor' | 'completedOrders'>('gmvMinor');
  const [sellerPage, setSellerPage] = useState(0);
  const [filters, setFilters] = useState<Partial<AdminAnalyticsFilters>>({});
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [comparisonMode, setComparisonMode] = useState<'previous' | 'off'>('previous');
  const [reportType, setReportType] = useState<'financial' | 'sales' | 'sellers' | 'products' | 'delivery' | 'orders'>('sales');
  const [urlInitialized, setUrlInitialized] = useState(false);
  const [data, setData] = useState<AdminAnalyticsSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const requestFilters = useMemo<AdminAnalyticsFilters>(() => ({
    ...filters,
    period,
    ...(period === 'custom' ? { startDate: customStartDate, endDate: customEndDate } : {}),
  }), [filters, period, customStartDate, customEndDate]);
  const orderDrilldownUrl = `/super/app/dashboard/orders?${new URLSearchParams(Object.fromEntries(
    Object.entries(requestFilters).filter(([, value]) => typeof value === 'string' && value),
  )).toString()}`;

  const loadAnalytics = useCallback(async (selectedPeriod: AdminAnalyticsPeriod, selectedFilters: AdminAnalyticsFilters) => {
    const request = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const result = await getAdminAnalytics(selectedPeriod, selectedFilters);
      if (request === requestId.current) setData(result);
    } catch (loadError) {
      console.error('Unable to load Super Admin analytics:', loadError);
      if (request === requestId.current) setError('Marketplace intelligence could not be loaded. Retry the request.');
    } finally {
      if (request === requestId.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const savedSection = params.get('section');
    if (sections.some((item) => item.id === savedSection)) {
      setSection(savedSection as (typeof sections)[number]['id']);
    } else {
      setSection(initialSection);
    }
    const initialPeriod = periods.find((item) => item.value === params.get('period'))?.value;
    if (initialPeriod) setPeriod(initialPeriod);
    const initialFilters: Partial<AdminAnalyticsFilters> = {};
    for (const [field] of filterFields) {
      const value = params.get(field);
      if (value) initialFilters[field] = value;
    }
    setFilters(initialFilters);
    setCustomStartDate(params.get('startDate') || '');
    setCustomEndDate(params.get('endDate') || '');
    setSellerSearch(params.get('sellerSearch') || '');
    const savedSort = params.get('sellerSort');
    if (savedSort === 'orders' || savedSort === 'commissionMinor' || savedSort === 'completedOrders' || savedSort === 'gmvMinor') {
      setSellerSort(savedSort);
    }
    const savedPage = Number(params.get('sellerPage'));
    if (Number.isInteger(savedPage) && savedPage >= 0) setSellerPage(savedPage);
    setComparisonMode(params.get('comparison') === 'off' ? 'off' : 'previous');
    const granularity = params.get('granularity');
    if (granularity === 'day' || granularity === 'week' || granularity === 'month') {
      setFilters((currentFilters) => ({ ...currentFilters, granularity }));
    }
    setUrlInitialized(true);
  }, [initialSection]);

  useEffect(() => {
    if (period === 'custom' && (!customStartDate || !customEndDate)) {
      setIsLoading(false);
      setError('Choose both a start and end date for the custom range.');
      return () => { requestId.current += 1; };
    }
    void loadAnalytics(period, requestFilters);
    return () => { requestId.current += 1; };
  }, [loadAnalytics, period, requestFilters, customStartDate, customEndDate]);

  useEffect(() => {
    if (!urlInitialized) return;
    const params = new URLSearchParams();
    params.set('period', period);
    if (section !== 'overview') params.set('section', section);
    for (const [field] of filterFields) {
      const value = filters[field];
      if (value) params.set(field, value);
    }
    if (filters.granularity) params.set('granularity', filters.granularity);
    if (comparisonMode !== 'previous') params.set('comparison', comparisonMode);
    if (sellerSearch.trim()) params.set('sellerSearch', sellerSearch.trim());
    if (sellerSort !== 'gmvMinor') params.set('sellerSort', sellerSort);
    if (sellerPage) params.set('sellerPage', String(sellerPage));
    if (period === 'custom') {
      if (customStartDate) params.set('startDate', customStartDate);
      if (customEndDate) params.set('endDate', customEndDate);
    }
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }, [urlInitialized, period, section, filters, customStartDate, customEndDate, comparisonMode, sellerSearch, sellerSort, sellerPage]);

  const refresh = () => void loadAnalytics(period, requestFilters);
  const current = data?.current;
  const previous = data?.previous;
  const trend = data?.trend.map((point) => ({
    ...point,
    gmv: point.gmvMinor / 100,
    verifiedPaystack: point.verifiedPaystackMinor / 100,
    commission: point.commissionMinor / 100,
    deliveryRevenue: point.deliveryRevenueMinor / 100,
    refunds: point.refundsMinor / 100,
  })) || [];
  const activeSection = sections.find((item) => item.id === section) || sections[0];
  const sellerRows = useMemo(() => {
    const search = sellerSearch.trim().toLowerCase();
    return [...(data?.salesBreakdowns.sellers || [])]
      .filter((seller) => !search || seller.name.toLowerCase().includes(search) || seller.id.toLowerCase().includes(search))
      .sort((left, right) => right[sellerSort] - left[sellerSort] || left.name.localeCompare(right.name));
  }, [data?.salesBreakdowns.sellers, sellerSearch, sellerSort]);
  const sellerPageSize = 20;
  const sellerPageCount = Math.max(1, Math.ceil(sellerRows.length / sellerPageSize));
  const pagedSellerRows = sellerRows.slice(sellerPage * sellerPageSize, (sellerPage + 1) * sellerPageSize);
  useEffect(() => {
    setSellerPage((page) => Math.min(page, sellerPageCount - 1));
  }, [sellerPageCount]);
  const filterChoices: Record<AnalyticsFilterField, Array<{ value: string; label: string }>> = {
    sellerId: (data?.filterOptions.sellers || []).map((item) => ({ value: item.id, label: item.name })),
    category: (data?.filterOptions.categories || []).map((value) => ({ value, label: value })),
    productId: (data?.filterOptions.products || []).map((item) => ({ value: item.id, label: item.name })),
    region: (data?.filterOptions.regions || []).map((value) => ({ value, label: value })),
    orderStatus: (data?.filterOptions.orderStatuses || []).map((value) => ({ value, label: value.replaceAll('_', ' ') })),
    paymentStatus: (data?.filterOptions.paymentStatuses || []).map((value) => ({ value, label: value.replaceAll('_', ' ') })),
    deliveryStatus: (data?.filterOptions.deliveryStatuses || []).map((value) => ({ value, label: value.replaceAll('_', ' ') })),
    paymentMethod: (data?.filterOptions.paymentMethods || []).map((value) => ({ value, label: value.replaceAll('_', ' ') })),
  };
  const filterAllLabels: Record<AnalyticsFilterField, string> = {
    sellerId: 'All sellers',
    category: 'All categories',
    productId: 'All products',
    region: 'All regions',
    orderStatus: 'All order statuses',
    paymentStatus: 'All payment statuses',
    deliveryStatus: 'All delivery statuses',
    paymentMethod: 'All payment methods',
  };

  const downloadReport = () => {
    if (!data) return;
    const params = new URLSearchParams({
      report: reportType,
      ...Object.fromEntries(Object.entries(requestFilters).filter(([, value]) => typeof value === 'string' && value)),
    });
    window.location.assign(`/api/super/analytics/reports?${params.toString()}`);
  };

  return (
    <AnalyticsComparisonContext.Provider value={comparisonMode === 'previous'}>
    <div className="space-y-6">
      <header className="flex flex-col gap-5 border-b border-white/10 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <div className="mb-2 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-amber-200">
            <ChartNoAxesCombined className="size-4" /> Agora · Marketplace intelligence
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">{activeSection.label}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Operational performance and verified financial activity, built from Agora marketplace records.
          </p>
        </div>
        {section !== 'live' && <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="analytics-period">Analytics date range</label>
          <select id="analytics-period" value={period} onChange={(event) => setPeriod(event.target.value as AdminAnalyticsPeriod)} className="h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white">
            {periods.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <label className="sr-only" htmlFor="analytics-granularity">Chart granularity</label>
          <select id="analytics-granularity" value={filters.granularity || 'auto'} onChange={(event) => setFilters((currentFilters) => ({
            ...currentFilters,
            granularity: event.target.value === 'auto' ? undefined : event.target.value as AdminAnalyticsFilters['granularity'],
          }))} className="h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white">
            <option value="auto">Auto buckets</option><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option>
          </select>
          <label className="sr-only" htmlFor="analytics-comparison">Comparison period</label>
          <select id="analytics-comparison" value={comparisonMode} onChange={(event) => setComparisonMode(event.target.value as 'previous' | 'off')} className="h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white">
            <option value="previous">Compare prior equivalent</option><option value="off">Hide comparisons</option>
          </select>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="size-10 border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Refresh analytics"
            title="Refresh analytics"
            onClick={refresh}
            disabled={isLoading}
          >
            <RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} />
          </Button>
        </div>}
      </header>

      {section !== 'live' && <section className="space-y-3 rounded-xl border border-white/[0.08] bg-black/20 p-4" aria-label="Global analytics filters">
        <div className="flex flex-wrap items-end gap-3">
          {period === 'custom' && (
            <>
              <label className="grid gap-1 text-[11px] text-slate-500">Start date<input type="date" value={customStartDate} max={customEndDate || new Date().toISOString().slice(0, 10)} onChange={(event) => setCustomStartDate(event.target.value)} className="h-9 rounded-lg border border-white/10 bg-slate-950 px-2 text-sm text-white" /></label>
              <label className="grid gap-1 text-[11px] text-slate-500">End date<input type="date" value={customEndDate} min={customStartDate || undefined} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setCustomEndDate(event.target.value)} className="h-9 rounded-lg border border-white/10 bg-slate-950 px-2 text-sm text-white" /></label>
            </>
          )}
          {filterFields.map(([field, label]) => (
            <label key={field} className="grid gap-1 text-[11px] text-slate-500">
              {label}
              <select value={filters[field] || ''} onChange={(event) => {
                setSellerPage(0);
                setFilters((currentFilters) => ({ ...currentFilters, [field]: event.target.value || undefined }));
              }} className="h-9 min-w-36 rounded-lg border border-white/10 bg-slate-950 px-2 text-xs text-white">
                <option value="">{filterAllLabels[field]}</option>
                {filterChoices[field].map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
              </select>
            </label>
          ))}
          <Button type="button" variant="outline" className="h-9 border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white" onClick={() => {
            setPeriod('30d');
            setFilters({});
            setCustomStartDate('');
            setCustomEndDate('');
            setComparisonMode('previous');
            setSellerPage(0);
          }}>Reset filters</Button>
        </div>
        <p className="text-[11px] text-slate-500">Date windows compare against the immediately preceding equivalent interval. Trend granularity follows the selected date window: daily, weekly, or monthly.</p>
      </section>}

      <nav className="-mx-1 overflow-x-auto pb-2" aria-label="Analytics sections">
        <div className="flex min-w-max gap-1 rounded-xl border border-white/[0.08] bg-black/20 p-1" role="tablist">
          {sections.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={section === item.id}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${section === item.id ? 'bg-amber-300 text-slate-950' : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'}`}
              onClick={() => setSection(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </nav>

      {data && section !== 'live' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-4 py-3 text-xs text-slate-400">
          <span>
            {data.coverage.complete
              ? 'Complete within the selected time window'
              : `Partial coverage: reached the safe scan limit for ${data.coverage.truncatedSources.join(', ')}`}
            {' · '}{number.format(data.coverage.scannedOrders)} order records scanned
          </span>
          <span>Generated {new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(data.generatedAt))}</span>
        </div>
      )}

      {section === 'live' ? <SuperAdminLiveMonitor /> : isLoading && !data ? <AnalyticsLoading /> : error ? (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-300/20 bg-rose-950/30 p-4 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={refresh}>Retry</Button>
        </div>
      ) : data && current && previous ? (
        <>
          {!data.coverage.complete && (
            <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200/20 bg-amber-300/[0.06] p-4 text-sm text-amber-100">
              <FileWarning className="mt-0.5 size-4 shrink-0 text-amber-200" />
              <p>
                Some records exceeded the per-query safety limit. Metrics are partial; use a shorter range or review the source collections before making business decisions.
              </p>
            </div>
          )}

          {section === 'sales' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <MetricCard title="Average order value" value={formatMoney(current.averageOrderValueMinor)} detail="Non-cancelled seller-order GMV / orders" tooltip="AOV uses seller-order documents; multi-seller checkouts can create multiple seller orders." comparison={compareValue(current.averageOrderValueMinor, previous.averageOrderValueMinor)} icon={Activity} tone="bg-cyan-300/10" />
                <MetricCard title="Sales growth" value={comparisonMode === 'previous' ? changeLabel(current.gmvMinor, previous.gmvMinor).replace(' vs previous period', '') : 'Not compared'} detail={comparisonMode === 'previous' ? 'GMV comparison with previous equivalent period' : 'Comparison is disabled'} tooltip="Percent change in non-cancelled seller-order GMV compared with the immediately preceding equal-length period." comparison={compareValue(current.gmvMinor, previous.gmvMinor)} icon={TrendingUp} tone="bg-amber-300/15" />
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                <Panel title="GMV by payment method" description="Order value by stored payment method, excluding cancelled orders; this is not settled revenue." icon={CreditCard}>
                  <ProgressList items={data.salesBreakdowns.paymentMethods.map((item) => ({ label: item.label, value: item.gmvMinor, detail: `${number.format(item.orders)} orders` }))} empty="No payment method records in this period." formatValue={formatMoney} />
                  <div className="border-t border-white/[0.06] px-5 py-3"><Link href={orderDrilldownUrl} className="text-xs font-medium text-amber-200 hover:text-amber-100">Drill into matching order records →</Link></div>
                </Panel>
                <Panel title="Revenue by product category" description="Only category identifiers explicitly captured on historical order lines are included." icon={Boxes}>
                  {data.salesBreakdowns.categories.length
                    ? <ProgressList items={data.salesBreakdowns.categories.map((item) => ({ label: item.label, value: item.gmvMinor, detail: `${number.format(item.units)} units` }))} empty="" formatValue={formatMoney} />
                    : <p className="px-5 py-6 text-sm text-slate-400">Not available: checkout order-line snapshots do not currently retain product category. Current catalog categories are not substituted for historical classification.</p>}
                  <div className="border-t border-white/[0.06] px-5 py-3"><Link href="/super/app/dashboard?view=products" className="text-xs font-medium text-amber-200 hover:text-amber-100">Drill into product listings →</Link></div>
                </Panel>
                <Panel title="GMV by recorded region" description="Uses only region or city values captured on the seller order." icon={Activity}>
                  {data.salesBreakdowns.regions.length
                    ? <ProgressList items={data.salesBreakdowns.regions.map((item) => ({ label: item.label, value: item.gmvMinor, detail: `${number.format(item.orders)} orders` }))} empty="" formatValue={formatMoney} />
                    : <p className="px-5 py-6 text-sm text-slate-400">No region or city was retained on orders in this period.</p>}
                </Panel>
                <Panel title="Peak purchasing hours" description="UTC hour of recorded non-cancelled seller orders; seller orders may represent one multi-seller checkout." icon={Clock3}>
                  <ProgressList items={data.salesBreakdowns.peakHours.map(({ hour, orders }) => ({ label: `${String(hour).padStart(2, '0')}:00 UTC`, value: orders, detail: `${number.format(orders)} orders` }))} empty="No timestamped orders in this period." />
                </Panel>
                <Panel title="Cancellation and refund trends" description="Cancellation is from order status; refunds are posted GHS ledger debits." icon={TrendingDown}>
                  <div className="h-64 p-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={data.salesBreakdowns.cancellationTrend.map((point) => ({ ...point, refundGhs: point.refundsMinor / 100 }))}>
                        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.07)" />
                        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} minTickGap={24} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} allowDecimals={false} />
                        <YAxis yAxisId="money" orientation="right" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(value: number) => compactCurrency.format(value)} />
                        <Tooltip contentStyle={{ background: '#10151d', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#f8fafc', fontSize: 12 }} />
                        <Line type="monotone" dataKey="orders" name="Orders" stroke="#7dd3fc" dot={false} />
                        <Line type="monotone" dataKey="cancelledOrders" name="Cancelled orders" stroke="#fb7185" dot={false} />
                        <Line yAxisId="money" type="monotone" dataKey="refundGhs" name="Posted refunds (GHS)" stroke="#c4b5fd" dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="border-t border-white/[0.06] px-5 py-3 text-xs text-slate-500">Refund amount in this period: {formatMoney(current.refundsMinor)} · see the financial ledger summary for source semantics.</div>
                  <div className="border-t border-white/[0.06] px-5 py-3"><Link href={orderDrilldownUrl} className="text-xs font-medium text-amber-200 hover:text-amber-100">Review underlying order records →</Link></div>
                </Panel>
              </div>
            </div>
          )}

          {section === 'overview' && (
            <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
              <MetricCard title="Gross merchandise value (GMV)" value={formatMoney(current.gmvMinor)} detail="Non-cancelled seller-order totals" tooltip="Sum of seller order totals, excluding cancelled, rejected, and refunded records. This is not platform revenue." comparison={compareValue(current.gmvMinor, previous.gmvMinor)} icon={BadgeDollarSign} tone="bg-amber-300/15" />
              <MetricCard title="Total orders" value={number.format(current.orderCount)} detail="Seller order records · previous equivalent period" tooltip="Count of seller order documents created in the selected window." comparison={compareValue(current.orderCount, previous.orderCount)} icon={ShoppingBag} tone="bg-sky-300/10" />
              <UnavailableCard title="Net merchandise sales" explanation="No authoritative order-level refund allocation or net-sales ledger is recorded." icon={Receipt} />
              <MetricCard title="Agora product commission revenue" value={formatMoney(current.commissionMinor)} detail="Posted commission ledger credits · previous period" tooltip="Sum of posted GHS AGORA_COMMISSION credit entries only. Commission eligibility and rate are not inferred from order totals." comparison={compareValue(current.commissionMinor, previous.commissionMinor)} icon={ArrowUpRight} tone="bg-yellow-300/10" />
              <MetricCard title="Delivery revenue" value={formatMoney(current.deliveryRevenueMinor)} detail="Posted DELIVERY_FEE GHS credits · previous period" tooltip="Sum of posted GHS DELIVERY_FEE credit entries only. Order delivery fees are not treated as recognized revenue without ledger confirmation." comparison={compareValue(current.deliveryRevenueMinor, previous.deliveryRevenueMinor)} icon={Truck} tone="bg-blue-300/10" />
              <UnavailableCard title="Total marketplace revenue" explanation="Delivery income, processing fees, and recognized revenue adjustments are not fully recorded." icon={Wallet} />
              <UnavailableCard title="Payment fees" explanation="No authoritative payment-processing cost entries are available in the marketplace ledger." icon={CreditCard} />
              <MetricCard title="Refund value" value={formatMoney(current.refundsMinor)} detail="Posted refund ledger debits · previous period" tooltip="Sum of posted GHS REFUND and PARTIAL_REFUND debit entries. This is ledger activity, not an order-level refund rate." comparison={compareValue(current.refundsMinor, previous.refundsMinor, true)} icon={ArrowDownRight} tone="bg-rose-300/10" />
              <UnavailableCard title="Seller payable" explanation="Posted payouts are recorded, but no authoritative outstanding payable balance is available." icon={Store} />
              <MetricCard title="Average order value (AOV)" value={formatMoney(current.averageOrderValueMinor)} detail="GMV divided by non-cancelled orders" tooltip="Non-cancelled GMV divided by non-cancelled seller order count." comparison={compareValue(current.averageOrderValueMinor, previous.averageOrderValueMinor)} icon={Activity} tone="bg-cyan-300/10" />
              <MetricCard title="Active buyers" value={number.format(current.activeBuyerCount)} detail="Distinct buyers with non-cancelled orders · previous period" tooltip="Distinct buyer IDs on non-cancelled orders within the selected time window." comparison={compareValue(current.activeBuyerCount, previous.activeBuyerCount)} icon={Users} tone="bg-violet-300/10" />
              <MetricCard title="Active sellers" value={number.format(data.sellerFunnel.activeSellers)} detail="Current seller profiles marked active; no historical snapshot" tooltip="Count of seller profiles whose current status is active. The stored workflow does not provide period-end historical snapshots." icon={Store} tone="bg-orange-300/10" />
              <MetricCard title="Completed deliveries" value={number.format(current.completedOrderCount)} detail="Orders recorded completed or delivered · previous period" tooltip="Completed order count uses stored order status or fulfillmentStatus=DELIVERED; shipped is not treated as delivered." comparison={compareValue(current.completedOrderCount, previous.completedOrderCount)} icon={CheckCircle2} tone="bg-emerald-300/10" />
              <MetricCard title="Order cancellation rate" value={`${current.orderCount ? (current.cancelledOrderCount / current.orderCount * 100).toFixed(1) : '0.0'}%`} detail={`${number.format(current.cancelledOrderCount)} cancelled / excluded orders` } tooltip="Cancelled, rejected, refunded, or returned seller orders divided by all orders in the period." comparison={compareValue(current.orderCount ? current.cancelledOrderCount / current.orderCount * 100 : 0, previous.orderCount ? previous.cancelledOrderCount / previous.orderCount * 100 : 0, true)} icon={ArrowDownRight} tone="bg-rose-300/10" />
            </div>
          )}

          {section === 'overview' && (
            <Panel title="Executive insights" description="Deterministic observations derived from this snapshot; no generated or inferred claims." icon={Activity}>
              <div className="grid gap-px bg-white/[0.06] sm:grid-cols-2 xl:grid-cols-3">
                {[
                  {
                    title: 'GMV movement',
                    text: comparisonMode === 'off'
                      ? 'Comparison is disabled.'
                      : previous.gmvMinor ? `${current.gmvMinor > previous.gmvMinor ? 'GMV increased' : current.gmvMinor < previous.gmvMinor ? 'GMV decreased' : 'GMV was unchanged'} ${Math.abs((current.gmvMinor - previous.gmvMinor) / previous.gmvMinor * 100).toFixed(1)}% compared with the previous equivalent period.` : 'No GMV baseline is available in the previous equivalent period.',
                  },
                  {
                    title: 'Seller concentration',
                    text: data.topSellers.length && current.gmvMinor ? `The leading seller accounts for ${(data.topSellers[0].gmvMinor / current.gmvMinor * 100).toFixed(1)}% of current GMV. Historical seller shares are not available to establish a concentration trend.` : 'There is not enough seller GMV data to calculate concentration.',
                  },
                  {
                    title: 'Cancellation movement',
                    text: comparisonMode === 'off'
                      ? `${(current.cancelledOrderCount / Math.max(1, current.orderCount) * 100).toFixed(1)}% of current orders were cancelled or excluded. Comparison is disabled.`
                      : previous.orderCount ? `${(current.cancelledOrderCount / Math.max(1, current.orderCount) * 100).toFixed(1)}% of current orders were cancelled or excluded, versus ${(previous.cancelledOrderCount / previous.orderCount * 100).toFixed(1)}% in the previous period.` : 'No previous-period order baseline is available for cancellation comparison.',
                  },
                ].map((insight) => (
                  <article key={insight.title} className="bg-slate-950/70 p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-200">{insight.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{insight.text}</p>
                  </article>
                ))}
              </div>
              <p className="border-t border-white/[0.06] px-5 py-3 text-xs text-slate-500">Category and regional performance are unavailable because order line snapshots do not retain category or region fields.</p>
            </Panel>
          )}

          {(section === 'overview' || section === 'sales' || section === 'financial' || section === 'sellers' || section === 'risk') && (
          <div className="grid gap-4 2xl:grid-cols-[1.7fr_1fr]">
            <Panel title="Marketplace performance" description="Daily, weekly, or monthly trend buckets within the selected rolling window." icon={ChartNoAxesCombined}>
              <div className="h-[330px] px-2 pb-4 pt-5 sm:px-4" aria-busy={isLoading}>
                {trend.some((point) => point.orders || point.gmvMinor || point.commissionMinor || point.deliveryRevenueMinor || point.refundsMinor) ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trend} margin={{ top: 8, right: 6, left: 2, bottom: 0 }}>
                      <defs>
                        <linearGradient id="agoraAnalyticsGmv" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f4c95d" stopOpacity={0.24} />
                          <stop offset="100%" stopColor="#f4c95d" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.07)" />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} minTickGap={24} />
                      <YAxis yAxisId="money" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(value: number) => compactCurrency.format(value)} width={68} />
                      <YAxis yAxisId="orders" orientation="right" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} allowDecimals={false} width={34} />
                      <Tooltip
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.key || ''}
                        formatter={(value, name) => [
                          name === 'Orders' ? number.format(Number(value)) : currency.format(Number(value)),
                          name,
                        ]}
                        contentStyle={{ background: '#10151d', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#f8fafc', fontSize: 12 }}
                        labelStyle={{ color: '#cbd5e1', marginBottom: 6 }}
                      />
                      <Area yAxisId="money" type="monotone" dataKey="gmv" name="GMV" stroke="#f4c95d" strokeWidth={2.5} fill="url(#agoraAnalyticsGmv)" activeDot={{ r: 4, fill: '#f4c95d' }} />
                      <Line yAxisId="money" type="monotone" dataKey="verifiedPaystack" name="Verified Paystack" stroke="#34d399" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                      <Line yAxisId="money" type="monotone" dataKey="commission" name="Posted commission" stroke="#c4b5fd" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                      <Line yAxisId="money" type="monotone" dataKey="deliveryRevenue" name="Posted delivery fees" stroke="#60a5fa" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                      <Line yAxisId="money" type="monotone" dataKey="refunds" name="Posted refunds" stroke="#fb7185" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                      <Line yAxisId="orders" type="monotone" dataKey="orders" name="Orders" stroke="#7dd3fc" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : <div className="flex h-full items-center justify-center text-sm text-slate-500">No orders recorded in this period.</div>}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-white/[0.06] px-5 py-3 text-xs text-slate-400">
                <span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-amber-300" />GMV · GHS</span>
                <span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-emerald-300" />Verified Paystack · GHS</span>
                <span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-violet-300" />Posted commission · GHS</span>
                <span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-blue-400" />Posted delivery fees · GHS</span>
                <span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-sky-300" />Order count</span>
                <span className="inline-flex items-center gap-2 text-slate-500">Verified Paystack volume: {formatMoney(current.verifiedPaystackMinor)}</span>
              </div>
              <div className="border-t border-white/[0.06] px-5 py-3">
                <Link href={orderDrilldownUrl} className="text-xs font-medium text-amber-200 hover:text-amber-100">Open order record drill-down →</Link>
                <span className="mx-3 text-white/15">·</span>
                <Link href="/super/app/dashboard?view=sellers" className="text-xs font-medium text-amber-200 hover:text-amber-100">Drill into seller records →</Link>
                <span className="mx-3 text-white/15">·</span>
                <Link href="/super/app/dashboard?view=products" className="text-xs font-medium text-amber-200 hover:text-amber-100">Browse product records →</Link>
              </div>
            </Panel>

            {(section === 'overview' || section === 'sellers' || section === 'risk') && <Panel title="Seller performance" description="Ranked by non-cancelled order GMV in this period." icon={Store}>
              {data.topSellers.length ? (
                <div className="divide-y divide-white/[0.06] px-5">
                  {data.topSellers.map((seller, index) => {
                    const share = current.gmvMinor ? seller.gmvMinor / current.gmvMinor * 100 : 0;
                    return (
                      <div key={seller.id} className="py-4">
                        <div className="mb-2 flex items-center justify-between gap-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-xs font-semibold text-amber-100">{index + 1}</span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-slate-200">{seller.name}</p>
                              <p className="mt-0.5 text-xs text-slate-500">{number.format(seller.orders)} orders · {share.toFixed(1)}% of GMV</p>
                            </div>
                          </div>
                          <span className="shrink-0 text-sm font-semibold tabular-nums text-white">{formatMoney(seller.gmvMinor)}</span>
                        </div>
                        <div className="ml-10 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                          <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-200" style={{ width: `${Math.min(100, share)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : <p className="px-5 py-8 text-sm text-slate-500">No seller orders in this period.</p>}
            </Panel>}
          </div>
          )}

          {(section === 'overview' || section === 'sellers' || section === 'products') && (
          <div className="grid gap-4 xl:grid-cols-2">
            <Panel title="Leading products" description="Product line snapshots captured on seller orders; cancelled orders are excluded." icon={Boxes}>
              {data.topProducts.length ? (
                <div className="divide-y divide-white/[0.06] px-5">
                  {data.topProducts.map((product) => (
                    <div key={product.id} className="flex items-center justify-between gap-4 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-200">{product.name}</p>
                        <p className="mt-1 text-xs text-slate-500">{number.format(product.units)} units</p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-100">{formatMoney(product.gmvMinor)}</p>
                    </div>
                  ))}
                </div>
              ) : <p className="px-5 py-8 text-sm text-slate-500">No product line items are available for this period.</p>}
            </Panel>

            <Panel title="Seller onboarding" description="Current marketplace pipeline from seller applications and profiles." icon={Users}>
              <div className="grid grid-cols-2 gap-px bg-white/[0.06] sm:grid-cols-3">
                {[
                  ['Applications', data.sellerFunnel.totalApplications],
                  ['Awaiting review', data.sellerFunnel.pendingApplications],
                  ['Approved applications', data.sellerFunnel.approvedApplications],
                  ['Active sellers', data.sellerFunnel.activeSellers],
                  ['Suspended sellers', data.sellerFunnel.suspendedSellers],
                  ['Active products scanned', data.sellerFunnel.activeProducts],
                ].map(([label, value]) => (
                  <div key={label} className="bg-slate-950/70 px-4 py-4">
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="mt-2 text-xl font-semibold tabular-nums text-white">{number.format(Number(value))}</p>
                  </div>
                ))}
              </div>
              {data.sellerFunnel.totalApplications > 0 && (
                <p className="border-t border-white/[0.06] px-5 py-3 text-xs text-slate-500">
                  {((data.sellerFunnel.approvedApplications / data.sellerFunnel.totalApplications) * 100).toFixed(1)}% of recorded applications are approved.
                </p>
              )}
            </Panel>
          </div>
          )}

          {section === 'products' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Total listings', data.productInsights.totalListings, 'Current catalog documents in the bounded scan'],
                  ['Active listings', data.productInsights.activeListings, 'Current active status in the bounded catalog scan'],
                  ['New listings', data.productInsights.newListings, 'Created in selected period where createdAt exists'],
                  ['Active listings with no sales', data.productInsights.activeListingsWithNoSales, 'No order line found in selected period'],
                ].map(([label, value, detail]) => (
                  <MetricCard key={label} title={String(label)} value={number.format(Number(value))} detail={String(detail)} icon={Boxes} tone="bg-amber-300/10" />
                ))}
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                <Panel title="Product listing growth" description="New product catalog records by bucket, using recorded createdAt timestamps." icon={TrendingUp}>
                  <div className="h-64 p-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.productInsights.listingTrend}>
                        <defs><linearGradient id="listingGrowth" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f4c95d" stopOpacity={0.25} /><stop offset="100%" stopColor="#f4c95d" stopOpacity={0} /></linearGradient></defs>
                        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.07)" />
                        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} minTickGap={24} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} allowDecimals={false} />
                        <Tooltip contentStyle={{ background: '#10151d', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#f8fafc', fontSize: 12 }} />
                        <Area type="monotone" dataKey="listings" name="New listings" stroke="#f4c95d" fill="url(#listingGrowth)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
                <Panel title="Inventory and category listing coverage" description="Only numeric non-negative stock fields and stored catalog category IDs are counted." icon={Boxes}>
                  <div className="grid grid-cols-3 gap-px bg-white/[0.06]">
                    {[
                      ['In stock', data.productInsights.inStock],
                      ['Out of stock', data.productInsights.outOfStock],
                      ['Inventory tracked', data.productInsights.inStock + data.productInsights.outOfStock],
                    ].map(([label, value]) => <div key={label} className="bg-slate-950/70 p-3"><p className="text-[11px] text-slate-500">{label}</p><p className="mt-2 text-lg font-semibold text-white">{number.format(Number(value))}</p></div>)}
                  </div>
                  {data.productInsights.byCategory.length
                    ? <ProgressList items={data.productInsights.byCategory.map(({ category, listings, activeListings, inStock, outOfStock }) => ({ label: category, value: listings, detail: `${activeListings} active · ${inStock} in stock · ${outOfStock} out of stock` }))} empty="" />
                    : <p className="p-5 text-sm text-slate-400">No product catalog records are available in the bounded scan.</p>}
                </Panel>
                <Panel title="Best-selling products" description="Ranked by units in non-cancelled order line snapshots." icon={ShoppingBag}>
                  <div className="divide-y divide-white/[0.06] px-5">
                    {data.productInsights.bestSellingProducts.slice(0, 10).map((product) => (
                      <div key={product.id} className="flex items-center justify-between gap-3 py-3">
                        <Link href={`/super/app/dashboard?view=products&search=${encodeURIComponent(product.name)}`} className="min-w-0 truncate text-sm font-medium text-slate-200 hover:text-amber-200">{product.name}</Link>
                        <span className="shrink-0 text-xs tabular-nums text-slate-400">{number.format(product.units)} units · {number.format(product.orders)} orders · {formatMoney(product.gmvMinor)}</span>
                      </div>
                    ))}
                    {!data.productInsights.bestSellingProducts.length && <p className="py-6 text-sm text-slate-500">No product sales recorded in this period.</p>}
                  </div>
                  <div className="border-t border-white/[0.06] px-5 py-3"><Link href="/super/app/dashboard?view=products" className="text-xs font-medium text-amber-200 hover:text-amber-100">Browse all product records →</Link></div>
                </Panel>
                <Panel title="Highest order volume" description="Ranked by distinct seller-order records containing each product." icon={ShoppingBag}>
                  <div className="divide-y divide-white/[0.06] px-5">
                    {data.productInsights.highestOrderVolumeProducts.slice(0, 10).map((product) => (
                      <div key={product.id} className="flex items-center justify-between gap-3 py-3">
                        <Link href={`/super/app/dashboard?view=products&search=${encodeURIComponent(product.name)}`} className="min-w-0 truncate text-sm font-medium text-slate-200 hover:text-amber-200">{product.name}</Link>
                        <span className="shrink-0 text-xs tabular-nums text-slate-400">{number.format(product.orders)} orders · {formatMoney(product.gmvMinor)}</span>
                      </div>
                    ))}
                    {!data.productInsights.highestOrderVolumeProducts.length && <p className="py-6 text-sm text-slate-500">No product sales recorded in this period.</p>}
                  </div>
                </Panel>
                <Panel title="Listing quality signals" description="No fabricated impressions, click-through or conversion rates." icon={Activity}>
                  <p className="p-5 text-sm leading-6 text-slate-400">The catalog type includes stock, view and click-like fields, but a verified impression/click event pipeline was not found. Conversion rates are therefore not calculated. Low-performing listings here means active catalog records without an order line in this selected period only.</p>
                </Panel>
              </div>
            </div>
          )}

          {(section === 'overview' || section === 'delivery' || section === 'health' || section === 'risk') && (
          <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-4">
            <Panel title="Order lifecycle" description={`${number.format(current.orderCount)} orders in the selected period.`} icon={Clock3}>
              <ProgressList
                items={data.statuses.map(({ status, count }) => ({ label: status, value: count }))}
                empty="No order status activity in this period."
              />
            </Panel>
            <Panel title="Fulfilment pipeline" description="Stored fulfilment status, falling back to the existing order status." icon={Store}>
              <ProgressList
                items={data.fulfillmentStatuses.map(({ status, count }) => ({ label: status, value: count }))}
                empty="No fulfilment status data in this period."
              />
            </Panel>
            <Panel title="Payment operations" description="Customer Paystack payment intents; subscription charges excluded." icon={CreditCard}>
              <ProgressList
                items={[
                  { label: 'Successful', value: data.paymentHealth.successful },
                  { label: 'Pending', value: data.paymentHealth.pending },
                  { label: 'Failed', value: data.paymentHealth.failed },
                  { label: 'Mismatch', value: data.paymentHealth.mismatch },
                  { label: 'Manual review', value: data.paymentHealth.reviewRequired },
                ]}
                empty="No customer payment attempts in this period."
              />
            </Panel>
            <Panel title="Payment methods" description="Order records grouped by their stored payment method." icon={Activity}>
              <ProgressList
                items={data.paymentMethods.map(({ method, count }) => ({ label: method, value: count }))}
                empty="No payment-method data in this period."
              />
            </Panel>
          </div>
          )}

          {section === 'financial' && (
            <div className="space-y-4">
              <Panel title="Recognized financial activity" description="Only posted, authoritative GHS ledger entries are included." icon={Wallet}>
                <div className="grid gap-px bg-white/[0.06] sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Posted customer payments', formatMoney(current.verifiedPaystackMinor)],
                    ['Posted Agora commission', formatMoney(current.commissionMinor)],
                    ['Posted refunds', formatMoney(current.refundsMinor)],
                    ['Posted seller payouts', formatMoney(current.sellerPayoutsMinor)],
                  ].map(([label, value]) => (
                    <div key={label} className="bg-slate-950/70 px-4 py-4">
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className="mt-2 text-lg font-semibold tabular-nums text-white">{value}</p>
                    </div>
                  ))}
                </div>
              </Panel>
              <Panel title="Unrecorded financial measures" description="These values are intentionally unavailable until authoritative ledger workflows exist." icon={FileWarning}>
                <div className="grid gap-px bg-white/[0.06] sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    ['Delivery fees charged / revenue', 'Order checkout marks fees unconfirmed; only posted DELIVERY_FEE credits qualify as recognized ledger revenue and are shown in the KPI.'],
                    ['Delivery fee adjustments / refunds', 'No authoritative delivery fee adjustment or refund ledger entries are available.'],
                    ['Delivery revenue by region / order', 'Delivery fees are not confirmed or recorded on the order ledger.'],
                    ['Processing costs / payment fees', 'No Paystack fee settlement records are stored in the ledger.'],
                    ['Marketplace net recognized revenue', 'No complete revenue and expense classification supports this calculation.'],
                    ['Chargebacks / operational adjustments', 'No authoritative chargeback or operating-adjustment ledger entries are available.'],
                    ['Contribution margin', 'Underlying marketplace operating costs are not recorded.'],
                    ['Pending / reversed commission', 'The inspected workflow records no pending or reversal commission entries.'],
                    ['Commission refunds', 'Refund ledger entries are not linked to commission reversals or refunded commission amounts.'],
                    ['Commission by seller / category', 'Seller commission is attributed only when posted ledger records contain sellerId; historical category commission is not recorded.'],
                    ['Seller payable / pending settlements', 'No authoritative seller payable balance or settlement lifecycle is available.'],
                    ['Completed / failed payouts', 'The ledger does not provide authoritative provider payout confirmations or failures.'],
                    ['Payment reconciliation / discrepancies', 'No provider settlement feed supports unmatched transactions or reconciliation status.'],
                  ].map(([label, explanation]) => (
                    <div key={label} className="bg-slate-950/70 px-4 py-4">
                      <p className="text-sm font-medium text-slate-200">{label}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{explanation}</p>
                    </div>
                  ))}
                </div>
              </Panel>
              <p className="rounded-xl border border-amber-200/15 bg-amber-300/[0.045] p-4 text-xs leading-5 text-slate-400">
                Agora&apos;s 5% commission policy is not applied to GMV to estimate earnings. Commission is recognized here only when an actual posted AGORA_COMMISSION ledger credit exists; not every order is assumed eligible.
              </p>
            </div>
          )}

          {section === 'buyers' && (
            <div className="space-y-4">
              <Panel title="Buyer activity" description="Registered users require an explicit buyer capability; purchasers are separately measured from non-cancelled orders." icon={Users}>
                <div className="grid gap-px bg-white/[0.06] sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Registered buyers', number.format(data.buyerInsights.registeredBuyers), 'User profiles with explicit buyer role/capability'],
                    ['New buyers', number.format(data.buyerInsights.newBuyers), 'Explicit buyer profiles created in this period'],
                    ['Active buyers', number.format(current.activeBuyerCount), comparisonMode === 'previous' ? changeLabel(current.activeBuyerCount, previous.activeBuyerCount) : 'Comparison disabled'],
                    ['Repeat buyers', number.format(data.buyerInsights.repeatBuyers), 'At least two distinct marketplace checkouts in this period'],
                    ['Repeat purchase rate', `${data.buyerInsights.repeatPurchaseRatePercent.toFixed(1)}%`, 'Repeat buyers / active buyers in the period'],
                    ['Single-purchase buyers', number.format(data.buyerInsights.singlePurchaseBuyers), 'One distinct checkout in this period; not lifetime first-time status'],
                    ['Purchase frequency', data.buyerInsights.averageOrderFrequency.toFixed(2), 'Seller order records per active buyer; split carts can count more than once'],
                    ['Average buyer spend', formatMoney(data.buyerInsights.averageSpendMinor), 'Period GMV divided by distinct active buyers'],
                  ].map(([label, value, detail]) => (
                    <div key={label} className="bg-slate-950/70 p-4">
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className="mt-2 text-xl font-semibold text-white">{value}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
                    </div>
                  ))}
                </div>
                <p className="border-t border-white/[0.06] px-5 py-3 text-xs leading-5 text-slate-500">No buyer names, emails, addresses, or IDs are returned in this aggregate view. Lifetime first-time status, repeat rate and retention require complete cross-period checkout history; they are not inferred from this bounded period.</p>
              </Panel>
              <Panel title="Buyer registration cohorts" description="Monthly user-profile creation cohorts for profiles explicitly marked as buyers." icon={Users}>
                {data.buyerInsights.cohorts.length
                  ? <ProgressList items={data.buyerInsights.cohorts.map(({ month, buyers }) => ({ label: month, value: buyers, detail: `${number.format(buyers)} registered buyers` }))} empty="" />
                  : <p className="p-5 text-sm text-slate-400">No explicit buyer profiles with a recorded creation date were found.</p>}
              </Panel>
              <Panel title="Buyer geography" description="Distinct purchasers by region/city stored on non-cancelled order delivery metadata; no buyer addresses or identities are displayed." icon={Activity}>
                {data.buyerInsights.geography.length
                  ? <ProgressList items={data.buyerInsights.geography.map(({ region, buyers }) => ({ label: region, value: buyers, detail: `${number.format(buyers)} purchasers` }))} empty="" />
                  : <p className="p-5 text-sm text-slate-400">No buyer region or city metadata was captured on orders in this period.</p>}
              </Panel>
            </div>
          )}

          {section === 'delivery' && (
            <div className="space-y-4">
              <Panel title="Delivery operations" description="Metrics use records from the existing deliveries collection and riderProfiles workflow." icon={Truck}>
                <div className="grid gap-px bg-white/[0.06] sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Total deliveries', number.format(data.deliveryInsights.total)],
                    ['Completed', number.format(data.deliveryInsights.completed)],
                    ['Pending / in progress', number.format(data.deliveryInsights.pending)],
                    ['Failed', number.format(data.deliveryInsights.failed)],
                    ['Cancelled', number.format(data.deliveryInsights.cancelled)],
                    ['Returned', number.format(data.deliveryInsights.returned)],
                    ['Success rate', `${data.deliveryInsights.successRate.toFixed(1)}%`, 'Delivered / (delivered + failed)'],
                    ['Cancellation rate', `${data.deliveryInsights.cancellationRate.toFixed(1)}%`, 'Cancelled / all created deliveries'],
                    ['Avg. completion time', data.deliveryInsights.averageCompletionHours === null ? 'Not recorded' : `${data.deliveryInsights.averageCompletionHours.toFixed(1)} hours`, 'Created to deliveredAt for completed deliveries with timestamps'],
                    ['Rider utilization', `${data.deliveryInsights.riderUtilizationPercent.toFixed(1)}%`, `${data.deliveryInsights.assignedRiders} assigned / ${data.deliveryInsights.approvedRiders} approved active riders · ${data.deliveryInsights.onlineRiders} online now`],
                    ['Delivery fees recorded', formatMoney(data.deliveryInsights.recordedFeesMinor), 'Delivery document fee fields; not verified revenue'],
                    ['Posted delivery revenue', formatMoney(current.deliveryRevenueMinor), 'Posted DELIVERY_FEE GHS ledger credits only'],
                  ].map(([label, value, detail]) => (
                    <div key={label} className="bg-slate-950/70 p-4">
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className="mt-2 text-lg font-semibold text-white">{value}</p>
                      {detail && <p className="mt-1 text-[11px] leading-5 text-slate-500">{detail}</p>}
                    </div>
                  ))}
                </div>
              </Panel>
              <div className="grid gap-4 xl:grid-cols-2">
                <Panel title="Delivery fee trend" description="Recorded delivery.document.deliveryFee values by creation period; these amounts are not treated as platform revenue." icon={Truck}>
                  <div className="h-64 p-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.deliveryInsights.feeTrend.map((point) => ({ ...point, fees: point.recordedFeesMinor / 100 }))}>
                        <defs><linearGradient id="deliveryFeesTrend" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#60a5fa" stopOpacity={0.25} /><stop offset="100%" stopColor="#60a5fa" stopOpacity={0} /></linearGradient></defs>
                        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.07)" />
                        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} minTickGap={24} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(value: number) => compactCurrency.format(value)} />
                        <Tooltip formatter={(value) => [currency.format(Number(value)), 'Recorded fees']} contentStyle={{ background: '#10151d', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#f8fafc', fontSize: 12 }} />
                        <Area type="monotone" dataKey="fees" name="Recorded fees" stroke="#60a5fa" fill="url(#deliveryFeesTrend)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
                <Panel title="Rider performance" description="Ranked by completed deliveries; rider IDs only, with no contact or account details." icon={Bike}>
                  {data.deliveryInsights.riderRankings.length
                    ? <div className="divide-y divide-white/[0.06] px-5">{data.deliveryInsights.riderRankings.map(({ id, deliveries, completed, failed }) => <div key={id} className="flex items-center justify-between gap-3 py-3"><Link href={`/super/app/dashboard/riders/${encodeURIComponent(id)}`} className="text-sm font-medium text-slate-200 hover:text-amber-200">Rider {id.slice(-6)}</Link><span className="text-xs text-slate-500">{completed} delivered · {failed} failed · {deliveries} assigned</span></div>)}</div>
                    : <p className="p-5 text-sm text-slate-400">No assigned riders on deliveries in this period.</p>}
                  <div className="border-t border-white/[0.06] px-5 py-3"><Link href="/super/app/dashboard/riders" className="text-xs font-medium text-amber-200 hover:text-amber-100">Open rider approvals and management →</Link></div>
                </Panel>
                <Panel title="Delivery by region" description="Region/city from stored pickup metadata; delivery records with no region are omitted." icon={Activity}>
                  {data.deliveryInsights.byRegion.length
                    ? <ProgressList items={data.deliveryInsights.byRegion.map(({ region, deliveries, completed, failed, recordedFeesMinor }) => ({ label: region, value: deliveries, detail: `${completed} delivered · ${failed} failed · ${formatMoney(recordedFeesMinor)} fees` }))} empty="" />
                    : <p className="p-5 text-sm text-slate-400">No delivery region metadata is recorded for this period.</p>}
                </Panel>
              </div>
              <p className="rounded-xl border border-amber-200/15 bg-amber-300/[0.045] p-4 text-xs leading-5 text-slate-400">Delivery fee fields on delivery documents are shown as recorded fees, not revenue. Revenue is shown only from posted DELIVERY_FEE ledger credits. Rider activity does not create or alter rider authentication, approvals, or assignments.</p>
            </div>
          )}

          {section === 'sellers' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Approved sellers', data.sellerInsights.approvedSellers, 'Profiles with approved or active status'],
                  ['Active sellers', data.sellerInsights.activeSellers, 'Current seller profile status'],
                  ['New sellers', data.sellerInsights.newSellers, 'Seller profiles created in this period'],
                  ['No sales this period', data.sellerInsights.sellersWithNoSales, 'Seller profiles without a scanned order in this period'],
                ].map(([label, value, detail]) => (
                  <MetricCard key={label} title={String(label)} value={number.format(Number(value))} detail={String(detail)} icon={Store} tone="bg-amber-300/10" />
                ))}
              </div>
              <Panel title="Seller ranking" description={`Ranked across the selected period · leading seller represents ${data.sellerInsights.concentrationPercent.toFixed(1)}% of current GMV.`} icon={Store}>
                <div className="flex flex-col gap-3 border-b border-white/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <input value={sellerSearch} onChange={(event) => { setSellerSearch(event.target.value); setSellerPage(0); }} placeholder="Search seller name or ID" aria-label="Search seller rankings" className="h-10 rounded-lg border border-white/10 bg-black/20 px-3 text-sm text-white placeholder:text-slate-500 sm:max-w-sm" />
                  <Link href="/super/app/dashboard?view=sellers" className="text-xs font-medium text-amber-200 hover:text-amber-100">Open seller management →</Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="bg-white/[0.025] text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Seller</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        {([
                          ['orders', 'Orders'],
                          ['completedOrders', 'Fulfilled'],
                          ['gmvMinor', 'GMV'],
                          ['commissionMinor', 'Posted commission'],
                        ] as const).map(([field, label]) => (
                          <th key={field} className="px-4 py-3 text-right font-medium">
                            <button type="button" className="hover:text-white" onClick={() => { setSellerSort(field); setSellerPage(0); }}>{label}{sellerSort === field ? ' ↓' : ''}</button>
                          </th>
                        ))}
                        <th className="px-4 py-3 text-right font-medium">Refunds</th>
                        <th className="px-4 py-3 text-right font-medium">Cancellation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {pagedSellerRows.map((seller) => (
                        <tr key={seller.id} className="text-slate-300">
                          <td className="px-4 py-3">
                            <Link href={`/super/app/dashboard?view=sellers&search=${encodeURIComponent(seller.name)}`} className="font-medium text-white hover:text-amber-200">{seller.name}</Link>
                            <p className="mt-1 text-[10px] text-slate-500">{seller.id}</p>
                          </td>
                          <td className="px-4 py-3 capitalize">{seller.status.replaceAll('_', ' ')}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{number.format(seller.orders)}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{seller.orders > seller.cancelledOrders ? `${(seller.completedOrders / (seller.orders - seller.cancelledOrders) * 100).toFixed(1)}%` : '—'}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{formatMoney(seller.gmvMinor)}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{seller.commissionMinor ? formatMoney(seller.commissionMinor) : '—'}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{seller.refundsMinor === null ? '—' : formatMoney(seller.refundsMinor)}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{seller.orders ? `${(seller.cancelledOrders / seller.orders * 100).toFixed(1)}%` : '—'}</td>
                        </tr>
                      ))}
                      {!sellerRows.length && <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500">No seller profiles or matching rankings in this period.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-3 text-xs text-slate-500">
                  <span>{sellerRows.length ? `Showing ${sellerPage * sellerPageSize + 1}-${Math.min((sellerPage + 1) * sellerPageSize, sellerRows.length)} of ${number.format(sellerRows.length)}` : 'No sellers'}</span>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={sellerPage === 0} onClick={() => setSellerPage((page) => Math.max(0, page - 1))} className="h-8 border-white/10 bg-transparent text-slate-300 disabled:opacity-40">Previous</Button>
                    <Button type="button" variant="outline" size="sm" disabled={sellerPage + 1 >= sellerPageCount} onClick={() => setSellerPage((page) => Math.min(sellerPageCount - 1, page + 1))} className="h-8 border-white/10 bg-transparent text-slate-300 disabled:opacity-40">Next</Button>
                  </div>
                </div>
                <p className="border-t border-white/[0.06] px-4 py-3 text-[11px] leading-5 text-slate-500">                Ranking shows up to 100 sellers from the bounded query snapshot. Commission and refunds are included only when posted ledger records are attributed to that seller; “—” means no seller-attributed ledger entry was found. Seller-by-category and seller-by-region sales are not estimated from mutable current profiles when the historical order snapshot is missing those dimensions.</p>
              </Panel>
              <div className="grid gap-4 xl:grid-cols-2">
                <Panel title="Seller performance by category" description="Only category identifiers explicitly captured on historical line items are included." icon={Boxes}>
                  {data.salesBreakdowns.sellerCategories.length
                    ? <div className="divide-y divide-white/[0.06] px-5">{data.salesBreakdowns.sellerCategories.slice(0, 20).map((item) => <div key={`${item.sellerId}-${item.category}`} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0 truncate text-sm text-slate-300">{item.category} · Seller {item.sellerId.slice(-6)}</span><span className="shrink-0 text-xs tabular-nums text-slate-400">{formatMoney(item.gmvMinor)}</span></div>)}</div>
                    : <p className="p-5 text-sm text-slate-400">Unavailable: order-line snapshots in the current workflow do not retain category identifiers. Current catalog categories are not substituted for historical data.</p>}
                </Panel>
                <Panel title="Seller performance by region" description="Uses only region/city metadata captured on each seller order." icon={Activity}>
                  {data.salesBreakdowns.sellerRegions.length
                    ? <div className="divide-y divide-white/[0.06] px-5">{data.salesBreakdowns.sellerRegions.slice(0, 20).map((item) => <div key={`${item.sellerId}-${item.region}`} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0 truncate text-sm text-slate-300">{item.region} · Seller {item.sellerId.slice(-6)}</span><span className="shrink-0 text-xs tabular-nums text-slate-400">{formatMoney(item.gmvMinor)} · {item.orders} orders</span></div>)}</div>
                    : <p className="p-5 text-sm text-slate-400">No per-seller regional breakdown is available because region/city is not consistently captured on seller orders.</p>}
                </Panel>
              </div>
            </div>
          )}

          {section === 'health' && (
            <div className="space-y-4">
              <Panel title="Business health" description="Marketplace outcome metrics from order, payment intent, seller, buyer, and ledger records." icon={ChartNoAxesCombined}>
                <div className="grid gap-px bg-white/[0.06] sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    ['Order fulfillment', `${data.marketplaceHealth.fulfillmentRatePercent.toFixed(1)}%`, 'Completed or delivered orders / non-cancelled orders'],
                    ['Order cancellation', `${data.marketplaceHealth.cancellationRatePercent.toFixed(1)}%`, 'Cancelled, rejected, refunded, or returned orders / all order records'],
                    ['Payment success', data.marketplaceHealth.paymentSuccessRatePercent === null ? 'Not recorded' : `${data.marketplaceHealth.paymentSuccessRatePercent.toFixed(1)}%`, 'Successful payment intents / successful and failed customer payment intents'],
                    ['Refund rate', data.marketplaceHealth.refundRatePercent === null ? 'Not recorded' : `${data.marketplaceHealth.refundRatePercent.toFixed(1)}%`, 'Orders explicitly marked refunded / orders with a stored payment status'],
                    ['Seller activity', data.marketplaceHealth.activeSellerRatePercent === null ? 'Not recorded' : `${data.marketplaceHealth.activeSellerRatePercent.toFixed(1)}%`, 'Approved sellers with non-cancelled sales in window / approved seller profiles'],
                    ['Buyer activity', number.format(data.marketplaceHealth.activeBuyerCount), 'Distinct buyer IDs with non-cancelled orders in window'],
                    ['Marketplace GMV growth', data.marketplaceHealth.gmvGrowthPercent === null ? 'No baseline' : `${data.marketplaceHealth.gmvGrowthPercent > 0 ? '+' : ''}${data.marketplaceHealth.gmvGrowthPercent.toFixed(1)}%`, 'Current GMV against the immediately preceding equivalent interval'],
                    ['Seller concentration', data.marketplaceHealth.sellerConcentrationPercent === null ? 'Not recorded' : `${data.marketplaceHealth.sellerConcentrationPercent.toFixed(1)}%`, 'Largest seller share of observed seller GMV'],
                    ['Category concentration', data.marketplaceHealth.categoryConcentrationPercent === null ? 'Not recorded' : `${data.marketplaceHealth.categoryConcentrationPercent.toFixed(1)}%`, 'Largest recorded order-line category share; absent if historical category is missing'],
                  ].map(([label, value, detail]) => (
                    <div key={label} className="bg-slate-950/70 p-4">
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className="mt-2 text-xl font-semibold text-white">{value}</p>
                      <p className="mt-1 text-[11px] leading-5 text-slate-500">{detail}</p>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel title="Operational health" description="Queue and service metrics; these describe current process state rather than commercial outcomes." icon={Activity}>
                <div className="grid gap-px bg-white/[0.06] sm:grid-cols-2">
                  <div className="bg-slate-950/70 p-4">
                    <p className="text-xs text-slate-500">Delivery success rate</p>
                    <p className="mt-2 text-xl font-semibold text-white">{data.marketplaceHealth.deliverySuccessRatePercent.toFixed(1)}%</p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">Completed / completed, failed, and returned delivery records.</p>
                  </div>
                  <div className="bg-slate-950/70 p-4">
                    <p className="text-xs text-slate-500">Payment reconciliation</p>
                    <p className="mt-2 text-xl font-semibold text-white">{number.format(data.paymentHealth.mismatch + data.paymentHealth.reviewRequired)} exceptions</p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">Intent mismatch and manual-review states; not provider settlement reconciliation.</p>
                  </div>
                </div>
                {data.marketplaceHealth.operationalBottlenecks.length ? (
                  <div className="divide-y divide-white/[0.06] px-5">
                    {data.marketplaceHealth.operationalBottlenecks.map((item) => (
                      <div key={item.label} className="flex items-center justify-between gap-4 py-3">
                        <div><p className="text-sm text-slate-200">{item.label}</p><p className="mt-1 text-[11px] text-slate-500">{item.source}</p></div>
                        <span className="rounded-full border border-amber-200/15 bg-amber-300/[0.06] px-3 py-1 text-xs font-semibold text-amber-100">{number.format(item.count)}</span>
                      </div>
                    ))}
                  </div>
                ) : <p className="p-5 text-sm text-slate-500">No measured operational bottlenecks in this filtered window.</p>}
                <p className="border-t border-white/[0.06] px-5 py-4 text-xs leading-5 text-slate-500">Unmatched provider transactions and payout settlement failures are not available without an authoritative provider settlement feed.</p>
              </Panel>
            </div>
          )}

          {section === 'risk' && (
            <Panel title="Evidence-based risk alerts" description="Rule matches surface for authorized human review; no automatic account or funds action is taken." icon={FileWarning}>
              <div className="divide-y divide-white/[0.06]">
                {data.riskAlerts.map((alert) => (
                  <article key={alert.id} className="grid gap-3 p-5 md:grid-cols-[1fr_auto]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-white">{alert.category}</h3>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${alert.severity === 'high' ? 'bg-rose-400/10 text-rose-200' : alert.severity === 'medium' ? 'bg-amber-300/10 text-amber-100' : 'bg-slate-400/10 text-slate-300'}`}>{alert.severity}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">Subject reference {alert.subject} · {number.format(alert.evidenceCount)} observed records</p>
                      {alert.reasons.map((reason) => <p key={reason} className="mt-2 text-sm leading-5 text-slate-300">{reason}</p>)}
                    </div>
                    <div className="self-start rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-400">Rule score <strong className="text-white">{alert.score}/100</strong></div>
                  </article>
                ))}
                {!data.riskAlerts.length && <p className="p-5 text-sm text-slate-500">No configured rule matched records in this filtered window. This does not establish that the marketplace is risk-free.</p>}
              </div>
              <div className="border-t border-white/[0.06] px-5 py-4 text-xs leading-5 text-slate-400">
                <p className="font-semibold text-slate-300">Rule thresholds</p>
                <p className="mt-1">Cancellations: {ADMIN_ANALYTICS_RISK_RULES.repeatedCancellations}+ per buyer · Failed payments: {ADMIN_ANALYTICS_RISK_RULES.failedPayments}+ per buyer · Seller refunds: {ADMIN_ANALYTICS_RISK_RULES.sellerRefundTransactions}+ posted entries · Delivery failures: {ADMIN_ANALYTICS_RISK_RULES.deliveryFailuresPerRider}+ per rider · Order frequency: {ADMIN_ANALYTICS_RISK_RULES.abnormalOrdersPerBuyerPerDay}+ per buyer or {ADMIN_ANALYTICS_RISK_RULES.abnormalOrdersPerSellerPerDay}+ per seller per UTC day.</p>
                <p className="mt-1">Scores are rule-priority indicators, not fraud probabilities. Signals can have legitimate explanations; confirm source records and provider evidence. Review actions require an authorized human and must be logged separately.</p>
              </div>
            </Panel>
          )}

          {section === 'reports' && (
            <Panel title="Reports center" description="Generate a date- and filter-scoped CSV on the server; access and export events are audited." icon={Download}>
              <div className="space-y-4 p-5">
                <label className="grid max-w-sm gap-2 text-xs text-slate-400">Report type
                  <select value={reportType} onChange={(event) => setReportType(event.target.value as typeof reportType)} className="h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white">
                    <option value="financial">Financial report</option>
                    <option value="sales">Sales report</option>
                    <option value="sellers">Seller performance</option>
                    <option value="products">Product performance</option>
                    <option value="delivery">Delivery performance</option>
                    <option value="orders">Order report</option>
                  </select>
                </label>
                <p className="text-sm leading-6 text-slate-400">The CSV is generated from authorized server-side aggregates and bounded record reads. Order exports omit buyer identities and delivery addresses; large order exports are streamed with a 5,000-record safety cap and coverage note.</p>
                <Button type="button" onClick={downloadReport} className="bg-amber-300 text-slate-950 hover:bg-amber-200">
                  <Download className="mr-2 size-4" /> Generate {reportType} CSV
                </Button>
              </div>
            </Panel>
          )}

          {(section === 'overview' || section === 'financial') && <section className="rounded-2xl border border-amber-200/15 bg-amber-300/[0.045] p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <FileWarning className="mt-0.5 size-4 shrink-0 text-amber-200" />
              <div className="space-y-1.5">
                <h2 className="text-sm font-semibold text-amber-100">Financial interpretation</h2>
                <p className="text-xs leading-5 text-slate-400">
                  GMV is based on non-cancelled seller-order totals; it is not Agora revenue or settled cash. Verified Paystack volume, commission, delivery revenue, refunds, and seller payouts are shown only from matching posted GHS ledger entries. Delivery document fee values are presented separately and not assumed to be recognized revenue.
                </p>
                <p className="text-xs text-slate-500">
                  Posted ledger activity · Commission {formatMoney(current.commissionMinor)} · Refunds {formatMoney(current.refundsMinor)} · Seller payouts {formatMoney(current.sellerPayoutsMinor)}
                </p>
              </div>
            </div>
          </section>}

          <p className="text-right text-xs text-slate-500">
            {isLoading ? 'Refreshing marketplace data…' : `Snapshot generated ${new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(data.generatedAt))}`}
          </p>
        </>
      ) : null}
    </div>
    </AnalyticsComparisonContext.Provider>
  );
}
