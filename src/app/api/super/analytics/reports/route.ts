import { NextResponse } from 'next/server';
import { normalizeAdminAnalyticsFilters, type AdminAnalyticsPeriod } from '@/lib/admin-analytics';
import { verifySuperAdminSession } from '@/lib/server/admin-auth';
import { writeAuditLog } from '@/lib/server/admin-audit';
import { loadAdminAnalytics, loadAdminAnalyticsOrderRows } from '@/lib/server/admin-analytics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ReportType = 'financial' | 'sales' | 'sellers' | 'products' | 'delivery' | 'orders';

const reportTypes: ReportType[] = ['financial', 'sales', 'sellers', 'products', 'delivery', 'orders'];

function csvCell(value: unknown) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function csv(rows: unknown[][]) {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

function createReportRows(type: ReportType, snapshot: Awaited<ReturnType<typeof loadAdminAnalytics>>) {
  const generatedAt = snapshot.generatedAt;
  const rows: unknown[][] = [['Report', type], ['Generated at (UTC)', generatedAt], ['Period', snapshot.period], ['Coverage', snapshot.coverage.complete ? 'Complete within safe scan limits' : `Partial: ${snapshot.coverage.truncatedSources.join('; ')}`], []];
  if (type === 'financial') {
    rows.push(['Metric', 'Current value (minor units)', 'Previous equivalent value (minor units)', 'Definition']);
    rows.push(
      ['GMV', snapshot.current.gmvMinor, snapshot.previous.gmvMinor, 'Non-cancelled seller-order totals; not platform revenue'],
      ['Posted customer payments', snapshot.current.verifiedPaystackMinor, snapshot.previous.verifiedPaystackMinor, 'Posted GHS CUSTOMER_PAYMENT credits'],
      ['Posted commission', snapshot.current.commissionMinor, snapshot.previous.commissionMinor, 'Posted GHS AGORA_COMMISSION credits'],
      ['Posted delivery revenue', snapshot.current.deliveryRevenueMinor, snapshot.previous.deliveryRevenueMinor, 'Posted GHS DELIVERY_FEE credits'],
      ['Posted refunds', snapshot.current.refundsMinor, snapshot.previous.refundsMinor, 'Posted GHS REFUND/PARTIAL_REFUND debits'],
      ['Posted seller payouts', snapshot.current.sellerPayoutsMinor, snapshot.previous.sellerPayoutsMinor, 'Posted GHS SELLER_PAYOUT debits'],
    );
  } else if (type === 'sales') {
    rows.push(['Dimension', 'Key', 'Orders or units', 'GMV (minor units)']);
    for (const point of snapshot.trend) rows.push(['Trend', point.key, point.orders, point.gmvMinor]);
    for (const item of snapshot.salesBreakdowns.categories) rows.push(['Category', item.label, item.units, item.gmvMinor]);
    for (const item of snapshot.salesBreakdowns.regions) rows.push(['Region', item.label, item.orders, item.gmvMinor]);
    for (const item of snapshot.salesBreakdowns.paymentMethods) rows.push(['Payment method', item.label, item.orders, item.gmvMinor]);
  } else if (type === 'sellers') {
    rows.push(['Seller ID', 'Seller', 'Status', 'Orders', 'Completed orders', 'Cancelled orders', 'GMV (minor units)', 'Commission (minor units)', 'Refunds (minor units)']);
    for (const item of snapshot.salesBreakdowns.sellers) rows.push([item.id, item.name, item.status, item.orders, item.completedOrders, item.cancelledOrders, item.gmvMinor, item.commissionMinor, item.refundsMinor ?? 'Not attributed']);
  } else if (type === 'products') {
    rows.push(['Product ID', 'Product', 'Units', 'Orders', 'GMV (minor units)']);
    for (const item of snapshot.productInsights.bestSellingProducts) rows.push([item.id, item.name, item.units, item.orders, item.gmvMinor]);
  } else if (type === 'delivery') {
    rows.push(['Delivery region', 'Deliveries', 'Completed', 'Failed', 'Recorded fees (minor units)']);
    for (const item of snapshot.deliveryInsights.byRegion) rows.push([item.region, item.deliveries, item.completed, item.failed, item.recordedFeesMinor]);
    rows.push([], ['Metric', 'Value'], ['Total deliveries', snapshot.deliveryInsights.total], ['Completed deliveries', snapshot.deliveryInsights.completed], ['Pending deliveries', snapshot.deliveryInsights.pending], ['Failed deliveries', snapshot.deliveryInsights.failed], ['Success rate (%)', snapshot.deliveryInsights.successRate]);
  }
  return rows;
}

function streamText(text: string) {
  const bytes = new TextEncoder().encode(text);
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.length) {
        controller.close();
        return;
      }
      const end = Math.min(offset + 64 * 1024, bytes.length);
      controller.enqueue(bytes.slice(offset, end));
      offset = end;
    },
  });
}

export async function GET(request: Request) {
  try {
    const admin = await verifySuperAdminSession();
    if (!admin) return NextResponse.json({ error: 'Super Admin authorization is required.' }, { status: 401 });
    const params = new URL(request.url).searchParams;
    const period = (params.get('period') || '30d') as AdminAnalyticsPeriod;
    const type = (params.get('report') || 'sales') as ReportType;
    if (!reportTypes.includes(type)) {
      return NextResponse.json({ error: 'Unsupported analytics report type.' }, { status: 400 });
    }
    let filters;
    try {
      filters = normalizeAdminAnalyticsFilters(period, {
      startDate: params.get('startDate') || undefined,
      endDate: params.get('endDate') || undefined,
      sellerId: params.get('sellerId') || undefined,
      category: params.get('category') || undefined,
      productId: params.get('productId') || undefined,
      region: params.get('region') || undefined,
      orderStatus: params.get('orderStatus') || undefined,
      paymentStatus: params.get('paymentStatus') || undefined,
      deliveryStatus: params.get('deliveryStatus') || undefined,
      paymentMethod: params.get('paymentMethod') || undefined,
      granularity: (params.get('granularity') || undefined) as 'day' | 'week' | 'month' | undefined,
      });
    } catch (validationError) {
      const message = validationError instanceof Error ? validationError.message : 'Invalid analytics report filters.';
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const snapshot = await loadAdminAnalytics(period, filters);
    const orderReport = type === 'orders' ? await loadAdminAnalyticsOrderRows(period, filters, 5000) : null;
    const rows = type === 'orders'
      ? [
          ['Report', type],
          ['Generated at (UTC)', snapshot.generatedAt],
          ['Period', period],
          ['Scanned', orderReport?.scanned || 0],
          ['Coverage', orderReport?.truncated ? 'Partial: 5,000 record safety limit reached' : 'Complete within safe scan limits'],
          [],
          ['Order ID', 'Marketplace order ID', 'Seller ID', 'Created at (UTC)', 'Order status', 'Fulfillment status', 'Payment status', 'Payment method', 'Total (minor units)', 'Line count'],
          ...(orderReport?.rows || []).map((row) => [row.id, row.marketplaceOrderId, row.sellerId, row.occurredAt || '', row.status, row.fulfillmentStatus, row.paymentStatus, row.paymentMethod, row.totalMinor ?? '', row.itemCount]),
        ]
      : createReportRows(type, snapshot);
    const body = csv(rows);
    const rowCount = type === 'orders'
      ? orderReport?.rows.length || 0
      : type === 'financial'
        ? 6
        : type === 'sales'
          ? snapshot.trend.length + snapshot.salesBreakdowns.categories.length
            + snapshot.salesBreakdowns.regions.length + snapshot.salesBreakdowns.paymentMethods.length
          : type === 'sellers'
            ? snapshot.salesBreakdowns.sellers.length
            : type === 'products'
              ? snapshot.productInsights.bestSellingProducts.length
              : snapshot.deliveryInsights.byRegion.length + 5;
    await writeAuditLog({
      admin,
      action: 'ANALYTICS_REPORT_EXPORTED',
      targetType: 'analytics-report',
      targetId: `${type}:${period}`,
      reason: 'Authorized Super Admin generated a bounded marketplace analytics CSV.',
      success: true,
      metadata: {
        report: type,
        period,
        rowCount,
        generatedAt: snapshot.generatedAt,
        coverageComplete: snapshot.coverage.complete && !orderReport?.truncated,
      },
    });
    return new Response(streamText(body), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="agora-${type}-${period}-${snapshot.generatedAt.slice(0, 10)}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Unable to generate Super Admin analytics report:', error);
    return NextResponse.json({ error: 'Analytics report generation failed. Please retry.' }, { status: 500 });
  }
}
