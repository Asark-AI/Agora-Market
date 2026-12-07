# Super Admin marketplace analytics

The analytics page reads marketplace records on the server and returns bounded aggregates to the Super Admin UI. The data action and report route require a verified Super Admin session. Order drill-downs and CSV reports omit buyer identifiers and delivery addresses.

## Date windows and filters

All date boundaries and trend buckets use UTC.

- Today and yesterday use UTC calendar days.
- Last 7/30/90 days and 12 months are rolling windows.
- This month and this year are month-to-date and year-to-date.
- Previous month is the full previous UTC calendar month.
- Custom dates are inclusive, are limited to 366 calendar days, and cannot include future dates.
- Comparisons use the preceding equivalent time window. The custom range compares to an equal-duration preceding window; month-to-date and year-to-date compare to the equivalent elapsed interval in the prior calendar period.

Seller, category, product, region, order status, payment status, delivery status, and payment method filters are retained in the URL and applied to matching order records. Payment and ledger records are included in dimension-filtered results only when their stored order/payment references can be matched. Metrics without a reliable relationship to those dimensions (for example, registered buyer profile counts or the current seller application queue) remain profile/queue totals and are labeled as such. Chart granularity can be selected independently of the date range.

## Marketplace health definitions

- Fulfillment rate: completed/delivered seller orders divided by non-cancelled seller orders.
- Cancellation rate: cancelled, rejected, refunded, or returned seller orders divided by seller-order records.
- Payment success rate: successful payment intents divided by successful plus failed customer payment intents. Pending and review states are excluded from this denominator.
- Refund rate: orders explicitly marked refunded or partially refunded divided by orders with a stored payment status. This is not a ledger-value refund/GMV ratio.
- Seller activity: approved sellers with non-cancelled orders in the selected window divided by approved seller profiles.
- Delivery success rate: completed delivery records divided by completed, failed, and returned delivery records.
- Seller concentration: largest seller's share of observed seller GMV.
- Category concentration: largest recorded order-line category's share of categorized GMV; it is unavailable when historical order lines lack category data.
- Marketplace growth: selected-window GMV compared with the preceding equivalent window. It is unavailable when no baseline GMV exists.

Business outcome measures are separated from operational queues. Queue counts use stored order, payment intent, delivery, and seller-application states; they are not provider settlement or payout reconciliation.

## Risk rules

Rules are deterministic and configurable in `ADMIN_ANALYTICS_RISK_RULES` in `src/lib/admin-analytics.ts`. Current rules flag:

- Three or more cancelled/excluded orders per buyer in the selected window.
- Three or more failed payment attempts per buyer.
- Three or more posted seller-attributed refund debits.
- Three or more failed delivery records per rider.
- Ten or more buyer orders or 30 or more seller orders per UTC day.
- A repeated provider transaction identifier on successful payment records.
- A payment intent at least five times the median positive customer payment amount, with a GHS 1,000 floor; this rule requires at least five observed payment amounts.
- Explicit payment mismatch or manual-review states.

Rule scores are prioritization indicators, not fraud probabilities. The alert includes the observed reason and evidence count, and masks subject references. Alerts do not suspend accounts, hold funds, or initiate investigations. Any sensitive follow-up must be performed by an authorized human and recorded through the existing administrative audit workflow.

Signals can have legitimate explanations. Missing activity does not establish that an account or transaction is safe, and unsupported fraud, chargeback, or provider-settlement claims are not inferred.

## Reports and data coverage

The Reports Center supports financial, sales, seller, product, delivery, and order CSVs. The report route re-checks Super Admin authorization, validates date/filter inputs, generates CSV server-side, sanitizes spreadsheet formula prefixes, sets private/no-store response headers, and records an `ANALYTICS_REPORT_EXPORTED` audit event.

Order exports use a 5,000-record safety cap and contain no buyer identity or address. CSV responses are emitted in 64 KiB chunks. Source collection queries are independently bounded at 5,000 documents; snapshots and reports surface partial coverage when a source reaches that cap. These bounded scans are not a substitute for scheduled rollups or background exports at larger marketplace scale.

## Live presence monitor

The Live Monitor is a separate, opt-in telemetry surface; it does not change order, payment, or ledger calculations.

- A signed-in, non-anonymous marketplace user must explicitly allow presence sharing. Super Admins and `/admin` or `/super` routes are excluded. The choice is stored per account in browser local storage and can be changed through the floating Privacy settings control.
- The client writes one presence record per authenticated UID to Realtime Database at `/marketplaceTelemetry/presence/{uid}`. It contains only session start, heartbeat, last page-view time, and a broad route category; route IDs, query strings, buyer details, and financial details are not collected.
- Realtime Database rules permit users to read/write only their own record and deny other client reads. The Super Admin endpoint verifies the existing server session before using Firebase Admin to read indexed active records. UIDs are never returned to the browser dashboard.
- Heartbeats run every 20 seconds. An account is active for 60 seconds after its last heartbeat. The dashboard polls the protected endpoint every 15 seconds, backing off to at most 60 seconds after failures, and caps results at 1,000 records. Stale records are excluded and up to 100 are pruned on each endpoint request.
- Multiple tabs for the same signed-in account share a single presence record, so the count is unique accounts, not browser tabs. If a tab disconnects while another tab remains open, the remaining tab restores its heartbeat on its next update.
- Anonymous visitors, authenticated users who have not opted in, product/search/cart/checkout events, and live order/payment transitions are not measured. The chart contains only samples observed while the Live Monitor is open; it is not a historical traffic series.

To enable the feature, set both `NEXT_PUBLIC_FIREBASE_DATABASE_URL` and `FIREBASE_DATABASE_URL` to the same Firebase Realtime Database URL, then deploy `database.rules.json` with `firebase deploy --only database`. The local emulator script starts the Realtime Database emulator on port 9000. Without a configured database, the API reports an explicit unavailable state and no placeholder traffic is shown.
