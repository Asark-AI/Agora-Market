import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { FieldPath, getFirestore } from 'firebase-admin/firestore';
import { categories } from '../src/lib/data.ts';
import { buildProductSearchPrefixes, productCategorySearchText } from '../src/lib/product-search.ts';

const PAGE_SIZE = 200;
const WRITE_BATCH_SIZE = 400;
const applyChanges = process.argv.includes('--apply');

async function main() {
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error('Set FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, and FIREBASE_ADMIN_PRIVATE_KEY before running the search-index backfill.');
  }
  if (projectId.startsWith('demo-') || process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true') {
    throw new Error('This backfill targets a configured Firebase project, not the local emulator.');
  }

  const app = getApps()[0] || initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
    ...(process.env.FIREBASE_DATABASE_URL ? { databaseURL: process.env.FIREBASE_DATABASE_URL } : {}),
  });
  const db = getFirestore(app);
  let scanned = 0;
  let updated = 0;
  let pendingWrites = 0;
  let batch = db.batch();

  async function flushBatch() {
    if (!pendingWrites || !applyChanges) {
      pendingWrites = 0;
      batch = db.batch();
      return;
    }
    await batch.commit();
    pendingWrites = 0;
    batch = db.batch();
  }

  let sellerCursor: FirebaseFirestore.QueryDocumentSnapshot | null = null;
  while (true) {
    let sellerQuery = db.collection('sellers').orderBy(FieldPath.documentId()).limit(PAGE_SIZE);
    if (sellerCursor) sellerQuery = sellerQuery.startAfter(sellerCursor);
    const sellers = await sellerQuery.get();
    if (sellers.empty) break;

    for (const sellerDocument of sellers.docs) {
      sellerCursor = sellerDocument;
      const sellerData = sellerDocument.data();
      const sellerName = typeof sellerData.name === 'string' ? sellerData.name : '';
      let productCursor: FirebaseFirestore.QueryDocumentSnapshot | null = null;

      while (true) {
        let productQuery = sellerDocument.ref.collection('products')
          .orderBy(FieldPath.documentId())
          .limit(PAGE_SIZE);
        if (productCursor) productQuery = productQuery.startAfter(productCursor);
        const products = await productQuery.get();
        if (products.empty) break;

        for (const productDocument of products.docs) {
          productCursor = productDocument;
          const product = productDocument.data();
          const categoryText = productCategorySearchText(product.categoryId, categories);
          const searchPrefixes = buildProductSearchPrefixes(product, sellerName, categoryText);
          const patch: Record<string, unknown> = { searchPrefixes };
          if (!Number.isFinite(product.views)) patch.views = 0;
          if (!Number.isFinite(product.favorites)) patch.favorites = 0;
          scanned += 1;
          if (Array.isArray(product.searchPrefixes)
            && product.searchPrefixes.length === searchPrefixes.length
            && product.searchPrefixes.every((prefix: unknown, index: number) => prefix === searchPrefixes[index])
            && patch.views === undefined
            && patch.favorites === undefined) continue;

          updated += 1;
          if (applyChanges) {
            batch.update(productDocument.ref, patch);
            pendingWrites += 1;
            if (pendingWrites >= WRITE_BATCH_SIZE) await flushBatch();
          }
        }
        if (products.size < PAGE_SIZE) break;
      }
    }
    if (sellers.size < PAGE_SIZE) break;
  }

  await flushBatch();
  console.log(JSON.stringify({
    projectId,
    mode: applyChanges ? 'apply' : 'dry-run',
    scanned,
    productsToUpdate: updated,
  }));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Product search backfill failed.');
  process.exitCode = 1;
});
