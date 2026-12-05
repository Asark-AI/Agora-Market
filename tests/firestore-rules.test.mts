import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

let environment: RulesTestEnvironment;

function userDb(uid: string) {
  return environment.authenticatedContext(uid, {
    email_verified: true,
    role: 'buyer',
    superAdmin: false,
    admin: false,
  }).firestore();
}

function superAdminDb(uid: string, claims: Record<string, unknown> = {}) {
  return environment.authenticatedContext(uid, {
    email_verified: true,
    role: 'super_admin',
    firebase: { sign_in_provider: 'password', sign_in_second_factor: 'totp' },
    ...claims,
  }).firestore();
}

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-agora-security-tests',
    firestore: {
      rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  });
});

after(async () => {
  await environment.cleanup();
});

beforeEach(async () => {
  await environment.clearFirestore();
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all([
      setDoc(doc(db, 'users', 'user-a'), { id: 'user-a', email: 'a@example.test' }),
      setDoc(doc(db, 'users', 'user-b'), { id: 'user-b', email: 'b@example.test' }),
      setDoc(doc(db, 'sellers', 'seller-a'), {
        userId: 'seller-user-a',
        status: 'active',
        isVerifiedArtisan: false,
      }),
      setDoc(doc(db, 'sellers', 'seller-b'), {
        userId: 'seller-user-b',
        status: 'active',
        isVerifiedArtisan: false,
      }),
      setDoc(doc(db, 'sellers', 'seller-a', 'customers', 'customer-a'), {
        name: 'Private customer A',
        email: 'customer-a@example.test',
      }),
      setDoc(doc(db, 'sellers', 'seller-a', 'products', 'product-a'), {
        sellerId: 'seller-a',
        name: 'Product A',
        price: 100,
        stock: 3,
        status: 'active',
      }),
      setDoc(doc(db, 'sellers', 'seller-a', 'orders', 'order-a'), {
        buyerId: 'user-b',
        sellerId: 'seller-a',
        total: 100,
      }),
      setDoc(doc(db, 'orders', 'order-b'), {
        buyerId: 'user-b',
        sellerId: 'seller-b',
        total: 200,
      }),
      setDoc(doc(db, 'payments', 'payment-a'), {
        buyerId: 'user-a',
        status: 'PENDING',
        amountMinor: 1000,
        currency: 'GHS',
        provider: 'paystack',
        verificationStatus: 'UNVERIFIED',
      }),
      setDoc(doc(db, 'payments', 'payment-b'), {
        buyerId: 'user-b',
        status: 'PENDING',
        amountMinor: 2000,
        currency: 'GHS',
        provider: 'paystack',
        verificationStatus: 'UNVERIFIED',
      }),
      setDoc(doc(db, 'chats', 'chat-a'), {
        participants: ['user-a', 'seller-user-a'],
        title: 'Existing private chat',
      }),
      setDoc(doc(db, 'reviews', 'review-b'), {
        buyerId: 'user-b',
        productId: 'product-b',
        rating: 5,
        comment: 'Review from B',
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
      setDoc(doc(db, 'notifications', 'notification-b'), {
        userId: 'user-b',
        message: 'Private notification',
      }),
      setDoc(doc(db, 'repairRequests', 'repair-a'), {
        buyerId: 'user-a',
        sellerId: 'seller-a',
        description: 'Private repair request',
      }),
      setDoc(doc(db, 'wishlist', 'user-b', 'items', 'product-b'), { productId: 'product-b' }),
      setDoc(doc(db, 'customers', 'legacy-customer'), {
        userId: 'user-b',
        email: 'private@example.test',
      }),
      setDoc(doc(db, 'aiShoppingToolAudit', 'audit-entry'), { actorId: 'user-b' }),
      setDoc(doc(db, 'apiRateLimits', 'limit-entry'), { scope: 'checkout', count: 1 }),
      setDoc(doc(db, 'adminAuditLogs', 'audit-entry'), { adminUid: 'admin-a' }),
      setDoc(doc(db, 'staff', 'staff-a'), { id: 'staff-a', name: 'Staff A' }),
    ]);
  });
});

test('users cannot read or update another user profile', async () => {
  const db = userDb('user-a');

  await assertFails(getDoc(doc(db, 'users', 'user-b')));
  await assertFails(updateDoc(doc(db, 'users', 'user-b'), { email: 'changed@example.test' }));
});

test('marketplace profiles stay inaccessible until required email OTP is completed', async () => {
  const unpreparedGoogle = environment.authenticatedContext('user-a', {
    email: 'a@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['a@example.test'] } },
  }).firestore();
  const pendingGoogle = environment.authenticatedContext('user-a', {
    email: 'a@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['a@example.test'] } },
    agora_email_otp_required: true,
    agora_email_otp_verified: false,
  }).firestore();
  const verifiedGoogle = environment.authenticatedContext('user-a', {
    email: 'a@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['a@example.test'] } },
    agora_email_otp_required: true,
    agora_email_otp_verified: true,
  }).firestore();
  const pendingPassword = environment.authenticatedContext('user-a', {
    email: 'a@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'password', identities: {} },
    agora_email_otp_required: true,
    agora_email_otp_verified: false,
  }).firestore();

  await assertFails(getDoc(doc(unpreparedGoogle, 'users', 'user-a')));
  await assertFails(getDoc(doc(pendingGoogle, 'users', 'user-a')));
  await assertFails(getDoc(doc(pendingPassword, 'users', 'user-a')));
  await assertSucceeds(getDoc(doc(verifiedGoogle, 'users', 'user-a')));
  await assertSucceeds(getDoc(doc(userDb('user-a'), 'users', 'user-a')));
});

test('verified email alone cannot create a seller while required OTP is pending', async () => {
  const pending = environment.authenticatedContext('pending-seller', {
    email: 'pending@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'password', identities: {} },
    agora_email_otp_required: true,
    agora_email_otp_verified: false,
  }).firestore();
  const verified = environment.authenticatedContext('verified-seller', {
    email: 'verified@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'password', identities: {} },
    agora_email_otp_required: true,
    agora_email_otp_verified: true,
  }).firestore();

  await assertFails(setDoc(doc(pending, 'sellers', 'pending-seller'), {
    userId: 'pending-seller',
    status: 'pending',
    subscriptionPlan: 'basic',
  }));
  await assertSucceeds(setDoc(doc(verified, 'sellers', 'verified-seller'), {
    userId: 'verified-seller',
    status: 'pending',
    subscriptionPlan: 'basic',
  }));
});

test('unverified existing sellers cannot access private seller data or create account records', async () => {
  const db = environment.authenticatedContext('unverified-seller', {
    email: 'seller@example.test',
    email_verified: false,
  }).firestore();

  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller'), {
      userId: 'unverified-seller',
      status: 'active',
      name: 'Existing Store',
    });
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller', 'customers', 'customer-1'), {
      name: 'Seller customer',
    });
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller', 'suppliers', 'supplier-1'), {
      name: 'Seller supplier',
    });
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller', 'orders', 'order-1'), {
      buyerId: 'buyer-1',
      total: 100,
    });
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller', 'repairRequests', 'repair-1'), {
      sellerId: 'existing-seller',
      description: 'Repair request',
    });
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller', 'stockAdjustments', 'adjustment-1'), {
      productId: 'product-1',
      quantity: 1,
    });
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller', 'payoutMethods', 'payout-1'), {
      type: 'bank',
    });
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller', 'purchaseOrders', 'purchase-1'), {
      status: 'draft',
    });
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller', 'messages', 'message-1'), {
      senderId: 'buyer-1',
    });
    await setDoc(doc(context.firestore(), 'sellers', 'existing-seller', 'products', 'product-1'), {
      sellerId: 'existing-seller',
      name: 'Product',
    });
  });
  await assertSucceeds(getDoc(doc(db, 'sellers', 'existing-seller')));
  await assertFails(getDocs(collection(db, 'sellers', 'existing-seller', 'customers')));
  await assertFails(getDocs(collection(db, 'sellers', 'existing-seller', 'suppliers')));
  await assertFails(getDocs(collection(db, 'sellers', 'existing-seller', 'orders')));
  await assertFails(getDocs(collection(db, 'sellers', 'existing-seller', 'repairRequests')));
  await assertFails(getDocs(collection(db, 'sellers', 'existing-seller', 'stockAdjustments')));
  await assertFails(getDocs(collection(db, 'sellers', 'existing-seller', 'payoutMethods')));
  await assertFails(getDocs(collection(db, 'sellers', 'existing-seller', 'purchaseOrders')));
  await assertFails(getDocs(collection(db, 'sellers', 'existing-seller', 'messages')));
  await assertSucceeds(getDocs(collection(db, 'sellers', 'existing-seller', 'products')));
  await assertFails(setDoc(doc(db, 'sellers', 'existing-seller', 'products', 'unverified-product'), {
    name: 'Unverified product',
  }));
  await assertFails(setDoc(doc(db, 'users', 'unverified-seller'), {
    id: 'unverified-seller',
    email: 'seller@example.test',
    roles: { buyer: true, seller: false, rider: false, admin: false },
  }));
  await assertFails(setDoc(doc(db, 'sellers', 'new-seller'), {
    userId: 'unverified-seller',
    status: 'pending',
    name: 'New Store',
  }));
});

test('Super Admin Firestore access requires a trusted role, verified email, and TOTP sign-in', async () => {
  const admin = superAdminDb('admin-a');
  const adminWithoutTotp = superAdminDb('admin-no-totp', {
    firebase: { sign_in_provider: 'password' },
  });
  const missingRole = environment.authenticatedContext('admin-no-role', {
    email_verified: true,
  }).firestore();
  const legacyClaim = environment.authenticatedContext('admin-legacy', {
    email_verified: true,
    superAdmin: true,
  }).firestore();
  const unverified = environment.authenticatedContext('admin-unverified', {
    email_verified: false,
    role: 'super_admin',
  }).firestore();

  await assertSucceeds(getDoc(doc(admin, 'adminAuditLogs', 'audit-entry')));
  await assertFails(setDoc(doc(admin, 'adminAuditLogs', 'client-forgery'), { adminUid: 'admin-a' }));
  await assertFails(getDoc(doc(adminWithoutTotp, 'adminAuditLogs', 'audit-entry')));
  await assertFails(getDoc(doc(missingRole, 'adminAuditLogs', 'audit-entry')));
  await assertFails(getDoc(doc(missingRole, 'users', 'user-b')));
  await assertFails(getDoc(doc(legacyClaim, 'adminAuditLogs', 'audit-entry')));
  await assertFails(getDoc(doc(unverified, 'adminAuditLogs', 'audit-entry')));
});

test('only TOTP-authenticated Super Admins can list staff records', async () => {
  const admin = superAdminDb('admin-a');
  const authenticatedUserWithoutAdminClaims = environment.authenticatedContext('user-without-admin-claims', {
    email: 'agoragh0@gmail.com',
    email_verified: true,
    firebase: { sign_in_provider: 'password' },
  }).firestore();
  const adminWithoutMfa = environment.authenticatedContext('admin-no-mfa', {
    email_verified: true,
    role: 'super_admin',
    firebase: { sign_in_provider: 'password' },
  }).firestore();

  const staff = await assertSucceeds(getDocs(collection(admin, 'staff')));
  assert.deepEqual(staff.docs.map((member) => member.id), ['staff-a']);
  await assertFails(getDocs(collection(adminWithoutMfa, 'staff')));
  await assertFails(getDocs(collection(authenticatedUserWithoutAdminClaims, 'staff')));
});

test('riders may read only their own profile and cannot write review state', async () => {
  const buyer = userDb('user-a');
  const admin = superAdminDb('admin-a');
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'riderProfiles', 'user-a'), {
      userId: 'user-a',
      status: 'pending',
    });
  });
  await assertSucceeds(getDoc(doc(buyer, 'riderProfiles', 'user-a')));
  await assertFails(getDoc(doc(buyer, 'riderProfiles', 'user-b')));
  await assertFails(setDoc(doc(buyer, 'riderProfiles', 'user-a'), {
    userId: 'user-a',
    status: 'approved',
    roles: { rider: true },
  }));
  await assertFails(getDoc(doc(admin, 'riderProfiles', 'user-a')));
  await assertFails(setDoc(doc(admin, 'riderProfiles', 'user-a'), { status: 'approved' }));
});

test('users cannot grant themselves the Super Admin profile role', async () => {
  const db = userDb('user-a');
  await assertFails(updateDoc(doc(db, 'users', 'user-a'), {
    role: 'Admin',
    superAdmin: true,
    roles: { admin: true, seller: false, rider: false },
  }));
});

test('Super Admin accounts cannot create marketplace seller profiles', async () => {
  const db = environment.authenticatedContext('admin-account', {
    email_verified: true,
    role: 'super_admin',
  }).firestore();

  await assertFails(setDoc(doc(db, 'sellers', 'admin-account'), {
    userId: 'admin-account',
    status: 'pending',
  }));
});

test('buyers cannot read another buyer order or saved plan data', async () => {
  const db = userDb('user-a');

  await assertFails(getDoc(doc(db, 'orders', 'order-b')));
  await assertFails(getDoc(doc(db, 'wishlist', 'user-b', 'items', 'product-b')));
});

test('buyers can query their own legacy and seller-scoped orders', async () => {
  const db = userDb('user-b');
  const [legacyOrders, sellerOrders] = await Promise.all([
    assertSucceeds(getDocs(query(collection(db, 'orders'), where('buyerId', '==', 'user-b')))),
    assertSucceeds(getDocs(query(collection(db, 'sellers', 'seller-a', 'orders'), where('buyerId', '==', 'user-b')))),
  ]);

  assert.deepEqual([...legacyOrders.docs, ...sellerOrders.docs].map((order) => order.id).sort(), ['order-a', 'order-b']);
});

test('buyers can only read their payment records and cannot create or modify payment state', async () => {
  const buyerA = userDb('user-a');
  const buyerB = userDb('user-b');

  await assertSucceeds(getDoc(doc(buyerA, 'payments', 'payment-a')));
  await assertFails(getDoc(doc(buyerA, 'payments', 'payment-b')));
  await assertFails(getDoc(doc(buyerB, 'payments', 'payment-a')));
  await assertFails(updateDoc(doc(buyerA, 'payments', 'payment-a'), { status: 'SUCCESS' }));
  await assertFails(updateDoc(doc(buyerA, 'payments', 'payment-a'), {
    amountMinor: 1,
    currency: 'USD',
    provider: 'other',
    verificationStatus: 'VERIFIED',
  }));
  await assertFails(setDoc(doc(buyerA, 'payments', 'forged-payment'), {
    buyerId: 'user-a',
    status: 'SUCCESS',
    amountMinor: 1,
    currency: 'GHS',
    provider: 'paystack',
    verificationStatus: 'VERIFIED',
  }));

  await assertFails(updateDoc(doc(buyerB, 'orders', 'order-b'), { paymentStatus: 'SUCCESS' }));
  await assertFails(updateDoc(doc(buyerB, 'orders', 'order-b'), { paymentProvider: 'paystack' }));
});

test('sellers cannot read buyer payment records or other sellers financial data', async () => {
  const sellerA = userDb('seller-user-a');
  await assertFails(getDoc(doc(sellerA, 'payments', 'payment-a')));
  await assertFails(getDoc(doc(sellerA, 'financialTransactions', 'paystack_payment-a')));
  await assertFails(getDoc(doc(sellerA, 'sellerSubscriptionLocks', 'seller-b')));
  await assertFails(updateDoc(doc(sellerA, 'sellers', 'seller-a', 'orders', 'order-a'), {
    paymentStatus: 'SUCCESS',
    paymentAmountMinor: 1,
    paymentProvider: 'paystack',
  }));
});

test('chat participants cannot add users to an existing conversation', async () => {
  const db = userDb('user-a');

  await assertFails(updateDoc(doc(db, 'chats', 'chat-a'), {
    participants: ['user-a', 'seller-user-a', 'user-b'],
  }));
  await assertSucceeds(updateDoc(doc(db, 'chats', 'chat-a'), { title: 'Updated by participant' }));
});

test('review owners cannot reassign reviews to another product', async () => {
  const db = userDb('user-b');

  await assertFails(updateDoc(doc(db, 'reviews', 'review-b'), { productId: 'product-a' }));
  await assertSucceeds(updateDoc(doc(db, 'reviews', 'review-b'), { rating: 4, comment: 'Edited by owner' }));
  await assertFails(setDoc(doc(db, 'reviews', 'review-forged'), {
    buyerId: 'user-a',
    productId: 'product-a',
    rating: 6,
    comment: 'Invalid rating',
    createdAt: '2026-01-01T00:00:00.000Z',
  }));
});

test('notification ownership and repair-request parties cannot be reassigned', async () => {
  const buyerA = userDb('user-a');
  const buyerB = userDb('user-b');

  await assertFails(getDoc(doc(buyerA, 'notifications', 'notification-b')));
  await assertFails(updateDoc(doc(buyerB, 'notifications', 'notification-b'), { userId: 'user-a' }));
  await assertFails(updateDoc(doc(buyerA, 'repairRequests', 'repair-a'), { sellerId: 'seller-b' }));
});

test('seller customer records are isolated to their owning seller', async () => {
  const sellerA = userDb('seller-user-a');
  const sellerB = userDb('seller-user-b');

  await assertSucceeds(getDoc(doc(sellerA, 'sellers', 'seller-a', 'customers', 'customer-a')));
  await assertFails(getDoc(doc(sellerB, 'sellers', 'seller-a', 'customers', 'customer-a')));
});

test('legacy shared customer directory is unavailable to clients', async () => {
  const db = userDb('user-a');

  await assertFails(getDoc(doc(db, 'customers', 'legacy-customer')));
  await assertFails(setDoc(doc(db, 'customers', 'new-customer'), { userId: 'user-a' }));
});

test('sellers cannot modify another seller listing or self-approve verification', async () => {
  const sellerA = userDb('seller-user-a');
  const sellerB = userDb('seller-user-b');

  await assertFails(updateDoc(doc(sellerB, 'sellers', 'seller-a', 'products', 'product-a'), { price: 1 }));
  await assertFails(updateDoc(doc(sellerA, 'sellers', 'seller-a'), { isVerifiedArtisan: true }));
  await assertFails(updateDoc(doc(sellerA, 'sellers', 'seller-a'), {
    customization: { paymentGateway: { secretKey: 'private-key' } },
  }));
  await assertFails(setDoc(doc(sellerA, 'sellers', 'seller-c'), {
    userId: 'seller-user-a',
    status: 'pending',
    customization: { paymentGateway: { secretKey: 'private-key' } },
  }));
});

test('sellers cannot grant themselves Premium or write subscription payment state', async () => {
  const seller = userDb('seller-user-a');
  const sellerProfile = doc(seller, 'sellers', 'seller-a');

  await assertFails(updateDoc(sellerProfile, { subscriptionPlan: 'premium' }));
  await assertFails(updateDoc(sellerProfile, {
    subscriptionPlan: 'basic',
    lastPaymentDate: '2026-10-05T00:00:00.000Z',
    nextPaymentDate: '2026-11-04T00:00:00.000Z',
  }));
  await assertFails(setDoc(doc(seller, 'sellers', 'seller-c'), {
    userId: 'seller-user-a',
    status: 'pending',
    subscriptionPlan: 'premium',
  }));
  await assertFails(getDoc(doc(seller, 'sellerSubscriptionLocks', 'seller-a')));
});

test('verified marketplace users can create a Basic seller profile and application atomically', async () => {
  const uid = 'new-seller';
  const db = userDb(uid);
  const sellerId = 'new-seller-profile';
  const batch = writeBatch(db);
  batch.set(doc(db, 'sellers', sellerId), {
    userId: uid,
    status: 'pending',
    subscriptionPlan: 'basic',
  });
  batch.set(doc(db, 'sellerApplications', sellerId), {
    userId: uid,
    sellerId,
    storeName: 'New Store',
    businessType: 'store',
    status: 'pending',
  });

  await assertSucceeds(batch.commit());
});

test('AI audit documents are inaccessible to client identities', async () => {
  const db = userDb('user-a');

  await assertFails(getDoc(doc(db, 'aiShoppingToolAudit', 'audit-entry')));
  await assertFails(setDoc(doc(db, 'aiShoppingToolAudit', 'forged-entry'), { actorId: 'user-a' }));
  await assertFails(getDoc(doc(db, 'apiRateLimits', 'limit-entry')));
  await assertFails(setDoc(doc(db, 'apiRateLimits', 'forged-limit'), { count: 100 }));
});
