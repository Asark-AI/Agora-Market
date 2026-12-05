# Marketplace product search

## Architecture

Normal product search uses a bounded Firestore collection-group query over
`sellers/{sellerId}/products`. `searchPrefixes` stores normalized word prefixes
for product names, descriptions, specifications/barcodes, seller names, and
the current product category. The server ranks matching results and rechecks
that both the product and its seller are active before returning a public
field allowlist. AI shopping and visual search remain separate, explicit flows.

Firestore does not provide general full-text search, fuzzy typo matching, or
global relevance ranking. This implementation avoids an external search-engine
dependency and full-catalog scans, but it does not claim million-product scale.
Each results request inspects at most 300 indexed candidates; users may need to
refine broad searches. Pagination rechecks that bounded candidate set so it
preserves ranking without skipping products, which means later pages incur
additional Firestore reads. If Agora needs typo tolerance or global ranking at
larger catalog sizes, adopt a managed search index such as Algolia or Typesense
with server-side Firestore change synchronization and deletion handling.

## Deployment

The Firebase project must have billing enabled to deploy the Firestore
composite index. A project with billing disabled can reject index deployment
with HTTP 403 before creating the search index.

1. Deploy the `products` collection-group composite index in
   `firestore.indexes.json`:

   ```powershell
   firebase deploy --only firestore:indexes
   ```

2. Set `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, and
   `FIREBASE_ADMIN_PRIVATE_KEY` in the operator's secure environment. Do not
   put service-account credentials in browser variables or commit them.
3. Run a dry-run to review the backfill count:

   ```powershell
   npm run search:backfill
   ```

4. Apply the index fields to existing seller product documents:

   ```powershell
   npm run search:backfill -- --apply
   ```

The backfill is paginated, idempotent, and updates only search prefixes and
missing `views`/`favorites` defaults. New or edited products receive their
prefixes from the existing seller product write path. Seller-name changes
refresh that seller's product prefixes in paginated write batches. Search
results also verify stored prefixes against current product and seller text;
malformed or stale index data is excluded.

## Search behavior and privacy

- Search is limited to 2–80 normalized characters and 6 terms.
- Results require an active product under an active seller and are serialized
  without seller contact details, cost price, or private account fields.
- Requests are rate-limited with the existing Firestore API rate-limit store.
- Search terms are aggregated without user IDs. Email/phone-shaped input is
  removed before analytics storage. Clicks are counted only after the referenced
  active product and seller are rechecked.
- Suggestions use indexed products, existing product categories, and recently
  aggregated popular searches; recent searches stay in the user's browser.
- Ranked results use a bounded candidate scan and support relevant, newest,
  price, and rating order. Typo tolerance is not provided by Firestore prefix
  queries; an external index is required if typo correction is a product need.

## Firestore indexes

The query requires a collection-group index on `status`, `searchPrefixes`
(array contains), and descending `views`. Deploy it before enabling this route.
