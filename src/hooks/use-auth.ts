
'use client';

import { create } from 'zustand';
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  serverTimestamp,
  query,
  where,
  onSnapshot,
  Unsubscribe,
  deleteDoc,
  increment,
  arrayUnion,
  documentId,
  limit,
  orderBy,
  startAfter,
  type DocumentReference,
  type Firestore,
  type QueryDocumentSnapshot,
  runTransaction,
  writeBatch,
} from 'firebase/firestore';
import { orderContainsProduct } from '@/lib/order-purchase';
import { hasCompletedMarketplaceEmailOtp } from '@/lib/email-verification';
import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseUser,
  type IdTokenResult,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth';
import { getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import type {
  Seller,
  User,
  Product,
  ServiceProduct,
  Order,
  Customer,
  Supplier,
  NewSupplier,
  RepairRequest,
  AuthState as PublicAuthState,
  Message,
  OrderItem,
  PurchaseOrder,
  StockAdjustment,
  PayoutMethod,
  ProductMedia,
} from '@/lib/types';
import { app, db, auth, storage, initializeFirebase } from '@/lib/firebase';
import { categories } from '@/lib/data';
import { buildProductSearchPrefixes, productCategorySearchText } from '@/lib/product-search';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError, isNetworkError } from '@/firebase/errors';
import {
  advanceStartup,
  failStartup,
  INITIAL_STARTUP_PROGRESS,
  type StartupStage,
} from '@/lib/app-startup';
import {
  FirebaseStartupError,
  logFirebaseStartupDiagnostic,
  toFirebaseStartupFailure,
  type FirebaseStartupErrorCode,
} from '@/lib/firebase-startup-error';

export interface AuthState extends PublicAuthState {
  unsubscribeListeners: Unsubscribe[];
  dashboardListenersInitialized: boolean;
  setLoading: (loading: boolean) => void;
  clearListeners: () => void;
  clearAllData: () => void;
  init: () => void;
  authListenerStarted: boolean;
  authUnsubscribe: Unsubscribe | null;
  startupAttempt: number;
  startupProgress: number;
  startupStage: StartupStage;
  startupError: string | null;
  startupErrorCode: FirebaseStartupErrorCode | null;
  refreshAuthProfile: (
    firebaseUser?: FirebaseUser | null,
    options?: { startup?: boolean; startupAttempt?: number },
  ) => Promise<void>;
  initDashboardListeners: () => void;
  addCustomer: (customerData: { name: string, email: string, phone: string }) => Promise<Customer>;
}

const UPLOAD_IDLE_TIMEOUT_MS = 120_000;
const STARTUP_TIMEOUT_MS = 30_000;
const SEARCH_INDEX_PAGE_SIZE = 300;
const isSuperAdminClaims = (claims: Record<string, unknown>) => (
  claims.role === 'super_admin' || claims.superAdmin === true
);

async function refreshSellerProductSearchIndex(firestore: Firestore, sellerId: string, sellerName: string) {
  const productCollection = collection(firestore, 'sellers', sellerId, 'products');
  let cursor: QueryDocumentSnapshot | null = null;

  while (true) {
    let productQuery = query(productCollection, orderBy(documentId()), limit(SEARCH_INDEX_PAGE_SIZE));
    if (cursor) {
      productQuery = query(productCollection, orderBy(documentId()), startAfter(cursor), limit(SEARCH_INDEX_PAGE_SIZE));
    }
    const snapshot = await getDocs(productQuery);
    if (snapshot.empty) return;

    const batch = writeBatch(firestore);
    snapshot.docs.forEach((productDocument) => {
      const product = productDocument.data();
      batch.update(productDocument.ref, {
        searchPrefixes: buildProductSearchPrefixes(
          product,
          sellerName,
          productCategorySearchText(product.categoryId, categories),
        ),
      });
    });
    await batch.commit();
    cursor = snapshot.docs[snapshot.docs.length - 1];
    if (snapshot.size < SEARCH_INDEX_PAGE_SIZE) return;
  }
}

export class EmailVerificationRequiredError extends Error {
  constructor(readonly email: string) {
    super('Verify your email address to finish signing in.');
    this.name = 'EmailVerificationRequiredError';
  }
}

function hasGoogleProvider(tokenResult: IdTokenResult) {
  if (tokenResult.signInProvider === 'google.com') return true;
  const firebaseClaim = tokenResult.claims.firebase;
  if (!firebaseClaim || typeof firebaseClaim !== 'object' || !('identities' in firebaseClaim)) return false;
  const identities = firebaseClaim.identities;
  return Boolean(
    identities
    && typeof identities === 'object'
    && Object.prototype.hasOwnProperty.call(identities, 'google.com'),
  );
}

async function prepareGoogleEmailOtp(user: FirebaseUser) {
  const response = await fetch('/api/auth/email-otp/google', {
    method: 'POST',
    headers: { Authorization: `Bearer ${await user.getIdToken()}` },
    cache: 'no-store',
  });
  const preparation = await response.json().catch(() => null) as {
    error?: string;
    requiresOtp?: boolean;
  } | null;
  if (!response.ok && preparation?.requiresOtp !== true) {
    throw new Error(preparation?.error || 'Agora could not verify this Google sign-in. Please try again.');
  }
  await user.reload();
  await user.getIdToken(true);
  return preparation?.requiresOtp === true;
}

const uploadFile = async (file: File, path: string): Promise<string> => {
  if (!storage) {
    throw new Error('Storage is unavailable.');
  }

  const storageRef = ref(storage, path);

  return new Promise<string>((resolve, reject) => {
    const uploadTask = uploadBytesResumable(storageRef, file, { contentType: file.type || undefined });
    let settled = false;
    let lastBytesTransferred = 0;
    let idleTimeout: ReturnType<typeof setTimeout>;

    const clearIdleTimeout = () => clearTimeout(idleTimeout);
    const rejectUpload = (error: Error) => {
      if (settled) return;
      settled = true;
      clearIdleTimeout();
      reject(error);
    };
    const resetIdleTimeout = () => {
      clearIdleTimeout();
      idleTimeout = setTimeout(() => {
        rejectUpload(new Error(`Upload stalled for ${file.name}. Check your connection and try again.`));
        uploadTask.cancel();
      }, UPLOAD_IDLE_TIMEOUT_MS);
    };

    resetIdleTimeout();
    uploadTask.on('state_changed', (snapshot) => {
      if (snapshot.bytesTransferred > lastBytesTransferred) {
        lastBytesTransferred = snapshot.bytesTransferred;
        resetIdleTimeout();
      }
    }, (error) => {
      rejectUpload(new Error(`Failed to upload ${file.name}: ${error.message}`));
    }, async () => {
      try {
        const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
        if (settled) return;
        settled = true;
        clearIdleTimeout();
        resolve(downloadUrl);
      } catch (error) {
        rejectUpload(new Error(`Failed to finalize ${file.name}: ${error instanceof Error ? error.message : 'Unknown error'}`));
      }
    });
  });
};

const prepareProductImage = async (file: File): Promise<File> => {
  if (!file.type.startsWith('image/') || typeof document === 'undefined') return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const maxDimension = 1600;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return file;

  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
  if (!blob) return file;

  return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.webp`, {
    type: 'image/webp',
    lastModified: file.lastModified,
  });
};

export async function uploadProductMedia(sellerId: string, imageFiles?: FileList, videoFiles?: FileList) {
  const imageUrls: string[] = [];
  const videoUrls: string[] = [];
  const productMedia: ProductMedia[] = [];

  for (const [index, file] of Array.from(imageFiles || []).entries()) {
    const originalUrl = await uploadFile(file, `sellers/${sellerId}/products/originals/${Date.now()}-${index}-${file.name}`);
    const optimizedFile = await prepareProductImage(file);
    const optimizedUrl = optimizedFile === file ? originalUrl : await uploadFile(optimizedFile, `sellers/${sellerId}/products/optimized/${Date.now()}-${index}-${optimizedFile.name}`);
    imageUrls.push(optimizedUrl);
    productMedia.push({ type: 'image', role: index === 0 ? 'primary' : 'gallery', originalUrl, optimizedUrl, originalName: file.name });
  }

  for (const [index, file] of Array.from(videoFiles || []).entries()) {
    const originalUrl = await uploadFile(file, `sellers/${sellerId}/products/videos/originals/${Date.now()}-${index}-${file.name}`);
    videoUrls.push(originalUrl);
    productMedia.push({ type: 'video', role: 'product_demo', originalUrl, playbackUrl: originalUrl, originalName: file.name });
  }

  return { imageUrls, videoUrls, productMedia };
}

const ensureFirestore = (): Firestore => {
  if (!db) {
    throw new Error('Firestore is unavailable.');
  }
  return db;
};

const createFallbackUser = (firebaseUser: FirebaseUser | null): User | null => {
  if (!firebaseUser) {
    return null;
  }

  return {
    id: firebaseUser.uid,
    name: firebaseUser.displayName || 'Signed In User',
    email: firebaseUser.email || '',
    role: 'Owner',
    emailVerified: firebaseUser.emailVerified,
    roles: { buyer: true, seller: false, rider: false, admin: false },
    accountStatus: 'active',
  };
};

const getAuthErrorMessage = (error: unknown) => {
  const code = (error as { code?: string })?.code;
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-login-credentials':
      return 'The email or password is incorrect.';
    case 'auth/email-already-in-use':
      return 'This email is already registered. Try signing in instead.';
    case 'auth/weak-password':
      return 'Choose a stronger password with at least 8 characters, a number, and a symbol.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact Agora support.';
    case 'auth/network-request-failed':
      return 'We could not connect to Agora. Check your connection and try again.';
    default:
      return 'Authentication failed. Please try again.';
  }
};

const syncServerSession = async (firebaseUser: FirebaseUser) => {
  const idToken = await firebaseUser.getIdToken(true);
  const response = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!response.ok) throw new Error('Unable to establish a secure session.');
};

const clearServerSession = async () => {
  await fetch('/api/auth/session', { method: 'DELETE' });
};

const invalidatePublicStorefrontCache = async (sellerId: string) => {
  try {
    const response = await fetch('/api/storefront/revalidate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ sellerId }),
    });
    if (!response.ok) console.warn('Public storefront cache invalidation was not accepted.');
  } catch (error) {
    console.warn('Public storefront cache invalidation could not reach the server:', error);
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  seller: null,
  user: null,
  firebaseUser: null,
  sellerProducts: [],
  sellerOrders: [],
  sellerCustomers: [],
  sellerSuppliers: [],
  sellerRepairRequests: [],
  sellerMessages: [],
  sellerPurchaseOrders: [],
  sellerStockAdjustments: [],
  sellerPayoutMethods: [],
  loading: true,
  initialized: false,
  authListenerStarted: false,
  authUnsubscribe: null,
  startupAttempt: 0,
  ...INITIAL_STARTUP_PROGRESS,
  dashboardListenersInitialized: false,
  unsubscribeListeners: [],

  setLoading: (loading) => set({ loading }),

  clearListeners: () => {
    get().unsubscribeListeners.forEach((unsub) => unsub());
    set({ unsubscribeListeners: [], dashboardListenersInitialized: false });
  },

  clearAllData: () => {
    get().clearListeners();
    set({
      user: null,
      firebaseUser: null,
      seller: null,
      sellerProducts: [],
      sellerOrders: [],
      sellerCustomers: [],
      sellerSuppliers: [],
      sellerRepairRequests: [],
      sellerMessages: [],
      sellerPurchaseOrders: [],
      sellerStockAdjustments: [],
      sellerPayoutMethods: [],
      loading: false,
      dashboardListenersInitialized: false,
    });
  },
  
  init: () => {
    if (get().initialized || get().authListenerStarted) return;

    get().authUnsubscribe?.();
    const startupAttempt = get().startupAttempt + 1;
    set({
      startupAttempt,
      authListenerStarted: true,
      loading: true,
      ...INITIAL_STARTUP_PROGRESS,
      startupStage: 'connecting',
    });

    let unsubscribe: Unsubscribe | null = null;
    let startupTimeout: ReturnType<typeof setTimeout> | null = null;
    const clearStartupTimeout = () => {
      if (startupTimeout !== null) clearTimeout(startupTimeout);
      startupTimeout = null;
    };
    const isCurrentAttempt = () => (
      get().startupAttempt === startupAttempt && get().startupErrorCode === null
    );
    const failAttempt = (
      error: unknown,
      stage: string,
      fallbackCode: FirebaseStartupErrorCode = 'initialization',
    ) => {
      if (!isCurrentAttempt()) return;
      clearStartupTimeout();
      unsubscribe?.();
      logFirebaseStartupDiagnostic(error, stage);
      set({
        ...failStartup(get(), toFirebaseStartupFailure(error, fallbackCode)),
        authListenerStarted: false,
        authUnsubscribe: null,
        initialized: false,
        loading: false,
      });
    };

    try {
      initializeFirebase();
    } catch (error) {
      failAttempt(error, 'initialization');
      return;
    }

    if (!app || !auth || !db) {
      failAttempt(
        new FirebaseStartupError('initialization', 'A required Firebase service was not initialized.'),
        'service availability',
      );
      return;
    }

    set(advanceStartup(get(), 'firebase-ready'));
    startupTimeout = setTimeout(() => {
      failAttempt(
        new FirebaseStartupError('timeout', 'Firebase startup did not complete before the startup deadline.'),
        'startup timeout',
      );
    }, STARTUP_TIMEOUT_MS);

    try {
      unsubscribe = onAuthStateChanged(
        auth,
        async (firebaseUser) => {
          if (!isCurrentAttempt()) return;
          const startup = !get().initialized;
          if (startup) {
            set(advanceStartup(get(), 'auth-state-restored'));
          }

          try {
            await get().refreshAuthProfile(firebaseUser, { startup, startupAttempt });
            if (startup && isCurrentAttempt()) {
              clearStartupTimeout();
              set({
                ...advanceStartup(get(), 'complete'),
                initialized: true,
                loading: false,
              });
            }
          } catch (error) {
            if (startup) failAttempt(error, 'session restoration', 'auth-initialization');
          }
        },
        (error) => {
          if (!get().initialized) failAttempt(error, 'authentication listener', 'auth-initialization');
        },
      );
      set({ authUnsubscribe: unsubscribe });
      set(advanceStartup(get(), 'auth-listener-ready'));
    } catch (error) {
      failAttempt(error, 'authentication initialization', 'auth-initialization');
    }
  },

  refreshAuthProfile: async (
    firebaseUserOverride?: FirebaseUser | null,
    options?: { startup?: boolean; startupAttempt?: number },
  ) => {
    const startup = options?.startup ?? false;
    const isCurrentStartup = () => (
      !startup
      || (options?.startupAttempt === get().startupAttempt && get().startupErrorCode === null)
    );
    if (!isCurrentStartup()) return;
    const authUser = firebaseUserOverride ?? auth?.currentUser ?? null;

    const previousFirebaseUser = get().firebaseUser;
    if (previousFirebaseUser && previousFirebaseUser.uid !== authUser?.uid) {
      get().clearAllData();
    }

    set({ firebaseUser: authUser });
    // Indicate we're loading profile data (prevents UI redirects before seller is fetched)
    set({ loading: true });

    if (!authUser) {
      get().clearAllData();
      set({
        user: null,
        firebaseUser: null,
        seller: null,
        loading: false,
        ...(startup ? {} : { initialized: true }),
      });
      return;
    }

    try {
      if (!db) {
        if (startup) throw new Error('Firestore is not initialized.');
        set({ user: null, seller: null, loading: false, initialized: true });
        return;
      }

      const tokenResult = await authUser.getIdTokenResult();
      if (!isCurrentStartup()) return;
      if (startup) set(advanceStartup(get(), 'token-restored'));
      const isSuperAdmin = isSuperAdminClaims(tokenResult.claims);
      if (isSuperAdmin) get().clearListeners();
      const emailOtpPending = tokenResult.claims.agora_email_otp_required === true
        && tokenResult.claims.agora_email_otp_verified !== true;
      const googleAccountAwaitingServerApproval = hasGoogleProvider(tokenResult)
        && tokenResult.claims.agora_email_otp_required !== false
        && tokenResult.claims.agora_email_otp_verified !== true;
      if (!isSuperAdmin && (emailOtpPending || googleAccountAwaitingServerApproval)) {
        set({
          firebaseUser: authUser,
          user: createFallbackUser(authUser),
          seller: null,
          loading: false,
          initialized: true,
        });
        return;
      }

      const userRef = doc(ensureFirestore(), 'users', authUser.uid);
      const userDoc = await getDoc(userRef);
      if (!isCurrentStartup()) return;
      if (startup) set(advanceStartup(get(), 'profile-loaded'));

      let userData: User;
      if (isSuperAdmin) {
        const storedUser = userDoc.exists() ? userDoc.data() as Partial<User> : {};
        userData = {
          id: authUser.uid,
          name: storedUser.name || authUser.displayName || 'Super Admin',
          email: authUser.email || storedUser.email || '',
          role: 'Admin',
          emailVerified: authUser.emailVerified,
          roles: { buyer: false, seller: false, rider: false, admin: true },
          accountStatus: 'active',
        };
        set({
          user: userData,
          seller: null,
          sellerProducts: [],
          sellerOrders: [],
          sellerCustomers: [],
          sellerSuppliers: [],
          sellerRepairRequests: [],
          sellerMessages: [],
          sellerPurchaseOrders: [],
          sellerStockAdjustments: [],
          sellerPayoutMethods: [],
        });
        return;
      }

      if (userDoc.exists()) {
        userData = {
          ...(userDoc.data() as User),
          id: userDoc.id,
          emailVerified: authUser.emailVerified,
        };
      } else {
        userData = {
          id: authUser.uid,
          name: authUser.displayName || 'New User',
          email: authUser.email || '',
          role: 'Owner',
          emailVerified: authUser.emailVerified,
          roles: { buyer: true, seller: false, rider: false, admin: false },
          accountStatus: 'active',
        };
        if (authUser.emailVerified) {
          await setDoc(userRef, userData);
          if (!isCurrentStartup()) return;
        }
      }
      set({ user: userData });

      const sellerQuery = query(collection(ensureFirestore(), 'sellers'), where('userId', '==', authUser.uid));
      const sellerSnapshot = await getDocs(sellerQuery);
      if (!isCurrentStartup()) return;

      if (!sellerSnapshot.empty) {
        const sellerDoc = sellerSnapshot.docs[0];
        const sellerData = { id: sellerDoc.id, ...sellerDoc.data() } as Seller;
        set({ seller: sellerData });
      } else {
        const fallbackSellerRef = doc(ensureFirestore(), 'sellers', authUser.uid);
        const fallbackSellerDoc = await getDoc(fallbackSellerRef);
        if (!isCurrentStartup()) return;
        if (fallbackSellerDoc.exists()) {
          const sellerData = { id: fallbackSellerDoc.id, ...fallbackSellerDoc.data() } as Seller;
          set({ seller: sellerData });
        } else {
          set({ seller: null });
        }
      }
      if (startup) set(advanceStartup(get(), 'seller-resolved'));
    } catch (error) {
      console.warn('Firebase auth state handling failed:', error);
      if (startup) throw error;
      const fallbackUser = createFallbackUser(authUser);
      set({
        firebaseUser: authUser,
        user: fallbackUser,
        seller: get().seller ?? null,
        loading: false,
        initialized: true,
      });
    } finally {
      if (isCurrentStartup()) {
        set({ loading: false, ...(startup ? {} : { initialized: true }) });
      }
    }
  },

  initDashboardListeners: () => {
    const { seller, dashboardListenersInitialized } = get();
    if (!seller || dashboardListenersInitialized) {
        return;
    }

    const unsubscribes: Unsubscribe[] = [];

    if (!db) {
        return;
    }

    const collectionsToSync = [
        { name: 'sellerProducts', path: `sellers/${seller.id}/products` },
        { name: 'sellerOrders', path: `sellers/${seller.id}/orders` },
        { name: 'sellerCustomers', path: `sellers/${seller.id}/customers` },
        { name: 'sellerSuppliers', path: `sellers/${seller.id}/suppliers` },
        { name: 'sellerRepairRequests', path: `sellers/${seller.id}/repairRequests` },
        { name: 'sellerMessages', path: `sellers/${seller.id}/messages` },
        { name: 'sellerPurchaseOrders', path: `sellers/${seller.id}/purchaseOrders` },
        { name: 'sellerStockAdjustments', path: `sellers/${seller.id}/stockAdjustments` },
        { name: 'sellerPayoutMethods', path: `sellers/${seller.id}/payoutMethods` },
    ];

    const firestore = db as NonNullable<typeof db>;

    collectionsToSync.forEach(({ name, path }) => {
        const q = query(collection(firestore, path));
        const unsub = onSnapshot(q,
            (snapshot) => {
                const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                set({ [name]: data });
            },
            (error) => {
              if (isNetworkError(error)) {
                errorEmitter.emit('network-error', error as Error);
                return;
              }
                const permissionError = new FirestorePermissionError({path, operation: 'read-list'}, error as Error);
                errorEmitter.emit('permission-error', permissionError);
            }
        );
        unsubscribes.push(unsub);
    });
    
    set({ 
        unsubscribeListeners: unsubscribes,
        dashboardListenersInitialized: true 
    });
  },

  signUp: async (email, password, name) => {
    if (!auth || !db) {
      throw new Error('Authentication is unavailable.');
    }

    const activeUser = auth.currentUser;
    if (activeUser && isSuperAdminClaims((await activeUser.getIdTokenResult(true)).claims)) {
      throw new Error('Super Admin identities are restricted to the admin workspace and cannot create buyer or seller accounts.');
    }

    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const { user } = userCredential;

    const nameParts = name.trim().split(/\s+/);
    const newUser: User = {
      id: user.uid,
      name,
      firstName: nameParts[0] || name,
      lastName: nameParts.slice(1).join(' '),
      email,
      role: 'Owner',
      emailVerified: user.emailVerified,
      roles: { buyer: true, seller: false, rider: false, admin: false },
      accountStatus: 'active',
    };
    set({ user: newUser, firebaseUser: user, loading: false, initialized: true });
    if (user.emailVerified) await setDoc(doc(ensureFirestore(), 'users', user.uid), newUser);
    await get().refreshAuthProfile(user);
    let verificationEmailSent = false;
    let verificationMethod: 'code' | null = null;
    let verificationError: string | undefined;
    try {
      const idToken = await user.getIdToken();
      const response = await fetch('/api/auth/email-otp/send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (response.ok) {
        verificationEmailSent = true;
        verificationMethod = 'code';
      } else {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        verificationError = result?.error || 'Agora could not send your verification code. Request another code from the verification screen.';
        console.warn('Agora email verification code could not be sent.', { status: response.status });
      }
    } catch (emailError) {
      verificationError = 'Agora could not reach the email verification service. Check your connection and request another code.';
      console.warn('Agora email verification request failed.', emailError instanceof Error ? emailError.name : 'Unknown error');
    }
    try {
      await user.getIdToken(true);
    } catch (refreshError) {
      console.warn('Agora could not refresh the account verification state.', refreshError instanceof Error ? refreshError.name : 'Unknown error');
    }

    return { user, verificationEmailSent, verificationMethod, verificationError };
  },

  logIn: async (email, password) => {
    if (!auth) {
      throw new Error('Authentication is unavailable.');
    }

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const authUser = userCredential.user;
      await authUser.reload();
      const refreshedUser = auth.currentUser ?? authUser;
      const tokenResult = await refreshedUser.getIdTokenResult(true);
      if (isSuperAdminClaims(tokenResult.claims)) {
        await signOut(auth);
        get().clearAllData();
        await clearServerSession();
        throw new Error('Super Admin accounts must use the separate /admin/sign-in page.');
      }
      if (hasGoogleProvider(tokenResult)) {
        const requiresOtp = await prepareGoogleEmailOtp(refreshedUser);
        if (requiresOtp) {
          set({
            firebaseUser: refreshedUser,
            user: createFallbackUser(refreshedUser),
            seller: null,
            loading: false,
            initialized: true,
          });
          await clearServerSession();
          throw new EmailVerificationRequiredError(refreshedUser.email || email);
        }
      }

      const refreshedTokenResult = await refreshedUser.getIdTokenResult();
      const fallbackUser = createFallbackUser(refreshedUser);
      set({ firebaseUser: refreshedUser, user: fallbackUser, loading: false, initialized: true });
      await get().refreshAuthProfile(refreshedUser);
      const emailOtpPending = refreshedTokenResult.claims.agora_email_otp_required === true
        && refreshedTokenResult.claims.agora_email_otp_verified !== true;
      if (!refreshedUser.emailVerified || emailOtpPending) {
        await clearServerSession();
        throw new EmailVerificationRequiredError(refreshedUser.email || email);
      }
      await syncServerSession(refreshedUser);
      return refreshedUser;
    } catch (error: any) {
      const invalidCredentialCodes = [
        'auth/invalid-credential',
        'auth/user-not-found',
        'auth/wrong-password',
        'auth/invalid-login-credentials',
      ];

      const invalidCredentialMessage = String(error?.message ?? '').toLowerCase().includes('invalid_login_credentials');

      if (error instanceof EmailVerificationRequiredError) throw error;
      if (error instanceof Error && error.message.includes('Super Admin accounts must use')) throw error;
      if (invalidCredentialCodes.includes(error?.code) || invalidCredentialMessage) {
        throw new Error('The email or password is incorrect.');
      }
      throw new Error(getAuthErrorMessage(error));
    }
  },

  sendPasswordReset: async (email) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) throw new Error('Enter a valid email address.');
    try {
      const response = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
        cache: 'no-store',
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || 'We could not send a password reset email. Please try again.');
    } catch (error) {
      if (error instanceof Error && error.message !== 'Failed to fetch') throw error;
      throw new Error('The reset request could not reach Agora. Check your connection and try again.');
    }
  },

  signInWithGoogle: async () => {
    if (!auth || !db) {
      throw new Error('Authentication is unavailable.');
    }

    const activeUser = auth.currentUser;
    if (activeUser && isSuperAdminClaims((await activeUser.getIdTokenResult(true)).claims)) {
      throw new Error('Super Admin accounts cannot create or switch into buyer or seller accounts.');
    }

    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    const { user } = result;
    await user.reload();
    const tokenResult = await user.getIdTokenResult(true);
    if (isSuperAdminClaims(tokenResult.claims)) {
      await signOut(auth);
      get().clearAllData();
      await clearServerSession();
      throw new Error('Super Admin accounts must use the separate /admin/sign-in page.');
    }

    const requiresOtp = await prepareGoogleEmailOtp(user);
    if (requiresOtp) {
      set({
        firebaseUser: user,
        user: createFallbackUser(user),
        seller: null,
        loading: false,
        initialized: true,
      });
      await clearServerSession();
      throw new EmailVerificationRequiredError(user.email || '');
    }

    const refreshedClaims = await user.getIdTokenResult();
    if (
      refreshedClaims.claims.agora_email_otp_required === true
      && refreshedClaims.claims.agora_email_otp_verified !== true
    ) {
      await clearServerSession();
      throw new EmailVerificationRequiredError(user.email || '');
    }

    await get().refreshAuthProfile(user);
    if (!user.emailVerified) {
      await clearServerSession();
      throw new EmailVerificationRequiredError(user.email || '');
    }
    await syncServerSession(user);
    return user;
  },

  logOut: async () => {
    if (!auth) {
      return;
    }
    try {
      await signOut(auth);
    } finally {
      get().clearAllData();
      set({ loading: false, initialized: true });
      await clearServerSession();
    }
  },

  setSeller: (seller) => set({ seller }),

  addSeller: async (sellerData, logoFile) => {
    const user = get().user;
    if (!user) throw new Error('User not authenticated');
    const currentAuthUser = auth?.currentUser;
    if (!currentAuthUser) throw new Error('Please sign in again to continue.');
    await currentAuthUser.reload();
    const authUser = auth?.currentUser;
    if (!authUser) throw new Error('Please sign in again to continue.');
    const tokenResult = await authUser.getIdTokenResult(true);
    if (isSuperAdminClaims(tokenResult.claims)) {
      throw new Error('Super Admin accounts cannot create seller profiles.');
    }
    if (!authUser.emailVerified || tokenResult.claims.email_verified !== true) {
      throw new EmailVerificationRequiredError(authUser.email || '');
    }
    if (!hasCompletedMarketplaceEmailOtp(tokenResult.claims, tokenResult.signInProvider)) {
      throw new EmailVerificationRequiredError(authUser.email || '');
    }
    if (sellerData.subscriptionPlan !== 'basic') {
      throw new Error('New seller profiles must start on the Basic plan.');
    }
    const finalSellerData: Omit<Seller, 'id'> = {
      ...sellerData,
      userId: authUser.uid,
      email: authUser.email || sellerData.email,
    };

    if (!db) {
        throw new Error('Firestore is unavailable.');
    }

    const firestore = ensureFirestore();
    const sellerRef = doc(collection(firestore, 'sellers'));
    let sellerDocumentCreated = false;
    let logoPath: string | null = null;
    let logoUrl: string | undefined;

    try {
      await setDoc(sellerRef, finalSellerData);
      sellerDocumentCreated = true;

      if (logoFile) {
        logoPath = `sellers/${sellerRef.id}/logo-${Date.now()}`;
        logoUrl = await uploadFile(logoFile, logoPath);
      }

      const applicationRef = doc(collection(firestore, 'sellerApplications'));
      const batch = writeBatch(firestore);
      if (logoUrl) batch.update(sellerRef, { logoUrl });
      batch.set(applicationRef, {
        userId: authUser.uid,
        sellerId: sellerRef.id,
        storeName: finalSellerData.name,
        businessType: finalSellerData.businessType,
        status: 'pending',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      const cleanupErrors: unknown[] = [];
      if (logoPath && logoUrl && storage) {
        try {
          await deleteObject(ref(storage, logoPath));
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError);
        }
      }
      if (sellerDocumentCreated) {
        try {
          await deleteDoc(sellerRef);
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError);
        }
      }
      if (cleanupErrors.length > 0) {
        throw new AggregateError(
          [error, ...cleanupErrors],
          'Store creation failed and the incomplete profile could not be fully removed.',
        );
      }
      throw error;
    }

    if (logoUrl) finalSellerData.logoUrl = logoUrl;
    const newSeller = { id: sellerRef.id, ...finalSellerData };
    set({ seller: newSeller as Seller });
    await get().refreshAuthProfile(auth?.currentUser ?? null);
    await new Promise((resolve) => setTimeout(resolve, 500));
    await get().refreshAuthProfile(auth?.currentUser ?? null);
    return newSeller as Seller;
  },

  addProduct: async (productData, imageFiles, videoFiles) => {
     const seller = get().seller;
    if (!seller) throw new Error('Seller not found');
    console.log('addProduct: start', { sellerId: seller.id, name: productData.name });

    const firestore = ensureFirestore();
    const { imageUrls, videoUrls, productMedia } = await uploadProductMedia(seller.id, imageFiles, videoFiles);

    if (!db) {
      throw new Error('Firestore is unavailable.');
    }

    try {
      console.log('addProduct: writing product to Firestore');
      const docRef = await addDoc(collection(firestore, 'sellers', seller.id, 'products'), {
        ...productData,
        searchPrefixes: buildProductSearchPrefixes(
          productData,
          seller.name,
          productCategorySearchText(productData.categoryId, categories),
        ),
        description: productData.description || productData.name || 'Product description pending',
        images: imageUrls,
        videos: videoUrls,
        productMedia,
        sellerId: seller.id,
        userId: seller.userId,
        createdAt: serverTimestamp(),
        views: 0,
        favorites: 0,
        clicks: 0,
        clickHistory: [],
      });
      console.log('addProduct: product created', docRef.id);
      await invalidatePublicStorefrontCache(seller.id);
      return { id: docRef.id };
    } catch (serverError: any) {
      if (isNetworkError(serverError)) errorEmitter.emit('network-error', serverError as Error);
      console.error('Failed to write product to Firestore:', serverError);
      throw new Error(serverError?.message || 'Failed to create product in database.');
    }
  },

  updateProduct: async (productId, updates) => {
     const seller = get().seller;
    if (!seller) throw new Error("Seller not authenticated.");
    const firestore = ensureFirestore();
    const productRef = doc(firestore, 'sellers', seller.id, 'products', productId);
    const snapshot = await getDoc(productRef);
    if (!snapshot.exists()) throw new Error('Product no longer exists.');
    const nextProduct = { ...snapshot.data(), ...updates };
    const searchPrefixes = buildProductSearchPrefixes(
      nextProduct,
      seller.name,
      productCategorySearchText(nextProduct.categoryId, categories),
    );
    await updateDoc(productRef, { ...updates, searchPrefixes });
    await invalidatePublicStorefrontCache(seller.id);
  },

  updateSeller: async (sellerId, updates) => {
    const firestore = ensureFirestore();
    const sellerRef = doc(firestore, 'sellers', sellerId);
    set(state => ({
        seller: state.seller ? { ...state.seller, ...updates } : null
    }));
    try {
        await updateDoc(sellerRef, updates);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: sellerRef.path,
            operation: 'update',
            requestResourceData: updates
        }, serverError as Error);
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
    if (typeof updates.name === 'string') {
      await refreshSellerProductSearchIndex(firestore, sellerId, updates.name);
    }
    await invalidatePublicStorefrontCache(sellerId);
  },

  updateSellerProfile: async (sellerId, updates, logoFile) => {
    const user = get().user;
    if (!user) throw new Error('User not authenticated');
    
    const finalUpdates: Partial<Seller> = { ...updates };

    if (logoFile) {
        finalUpdates.logoUrl = await uploadFile(logoFile, `sellers/${sellerId}/logo-${Date.now()}`);
    }

    const sellerRef = doc(ensureFirestore(), 'sellers', sellerId);
    
    set(state => ({
        seller: state.seller ? { ...state.seller, ...finalUpdates } : null
    }));

    try {
      await updateDoc(sellerRef, finalUpdates);
    } catch (serverError) {
      const permissionError = new FirestorePermissionError({
        path: sellerRef.path,
        operation: 'update',
        requestResourceData: finalUpdates
      }, serverError as Error);
      errorEmitter.emit('permission-error', permissionError);
      throw serverError;
    }
    if (typeof finalUpdates.name === 'string') {
      await refreshSellerProductSearchIndex(ensureFirestore(), sellerId, finalUpdates.name);
    }
    await invalidatePublicStorefrontCache(sellerId);
  },

  addSupplier: async (supplierData) => {
    const seller = get().seller;
    if (!seller) throw new Error('Seller not authenticated');
    await addDoc(collection(ensureFirestore(), 'sellers', seller.id, 'suppliers'), {
      ...supplierData,
      userId: seller.userId,
      totalSpent: 0,
    });
  },

  deleteSeller: async (sellerId) => {
    const sellerRef = doc(ensureFirestore(), 'sellers', sellerId);
    await deleteDoc(sellerRef);
    get().logOut();
  },

  addRepairRequest: async (sellerId, userId, requestData, photoFiles) => {
    const photoUrls: string[] = [];
    if (photoFiles) {
        for (const file of Array.from(photoFiles)) {
            const url = await uploadFile(file, `repairRequests/${userId}/${Date.now()}-${file.name}`);
            photoUrls.push(url);
        }
    }
    
    await addDoc(collection(ensureFirestore(), 'repairRequests'), {
      ...requestData,
      sellerId,
      buyerId: userId,
      userId: userId,
      status: 'pending',
      photos: photoUrls,
      createdAt: serverTimestamp(),
      ticketNumber: `R${Date.now().toString().slice(-6)}`
    });
  },

  updateRepairRequest: async (repairId, updates) => {
    const repairRef = doc(ensureFirestore(), 'repairRequests', repairId);
    await updateDoc(repairRef, updates);
  },
  
  addOrder: async (sellerId, orderData, customerDetails) => {
    let customerId;
    const customers = collection(ensureFirestore(), 'sellers', sellerId, 'customers');
    const q = query(customers, where('email', '==', customerDetails.email));
    const customerSnapshot = await getDocs(q);

    if (customerSnapshot.empty) {
      const customerDoc = await addDoc(customers, {
        ...customerDetails,
        totalOrders: 1,
        totalSpent: orderData.total,
        lastOrderDate: new Date().toISOString(),
      });
      customerId = customerDoc.id;
    } else {
      const customerDoc = customerSnapshot.docs[0];
      customerId = customerDoc.id;
      await updateDoc(customerDoc.ref, {
        totalOrders: increment(1),
        totalSpent: increment(orderData.total),
        lastOrderDate: new Date().toISOString(),
      });
    }

    await addDoc(collection(ensureFirestore(), 'orders'), {
      ...orderData,
      buyerId: customerId,
      sellerId: sellerId,
      date: new Date().toISOString(),
      status: 'pending'
    });
  },

    addWalkInOrder: async (items, total, customerId, paymentMethod) => {
        const seller = get().seller;
        if (!seller) throw new Error("Seller not found");

        const docRef = await addDoc(collection(ensureFirestore(), 'sellers', seller.id, 'orders'), {
            buyerId: customerId,
            userId: customerId,
            date: new Date().toISOString(),
            total: total,
            status: 'fulfilled',
            items,
            paymentMethod,
        });

        const customerRef = doc(ensureFirestore(), 'sellers', seller.id, 'customers', customerId);
        await updateDoc(customerRef, {
            totalOrders: increment(1),
            totalSpent: increment(total),
            lastOrderDate: new Date().toISOString(),
        });
        
        for (const item of items) {
            if (item.quantity > 0) {
                const productRef = doc(ensureFirestore(), 'sellers', seller.id, 'products', item.productId);
                await updateDoc(productRef, {
                  stock: increment(-item.quantity),
                  soldCount: increment(item.quantity),
                });
            }
        }
        
        return docRef.id;
    },
    
    addCustomer: async (customerData) => {
        const seller = get().seller;
        if (!seller) throw new Error("Seller not found");
        
        const q = query(collection(ensureFirestore(), 'sellers', seller.id, 'customers'), where("email", "==", customerData.email));
        const existing = await getDocs(q);
        if (!existing.empty) {
            throw new Error("A customer with this email already exists.");
        }
        
        const newCustomerRef = doc(collection(ensureFirestore(), 'sellers', seller.id, 'customers'));

        const newCustomer: Omit<Customer, 'id'> & { id: string } = {
            id: newCustomerRef.id,
            userId: newCustomerRef.id,
            name: customerData.name,
            email: customerData.email,
            phone: customerData.phone || '',
            avatar: `https://i.pravatar.cc/150?u=${customerData.email}`,
            lastOrderDate: new Date().toISOString(),
            totalOrders: 0,
            totalSpent: 0,
            regionId: seller.regionId,
        };
        await setDoc(newCustomerRef, newCustomer);
        return newCustomer as Customer;
    },

  
  addPurchaseOrder: (po) => {
    const seller = get().seller;
    if (!seller) return;
    addDoc(collection(ensureFirestore(), 'sellers', seller.id, 'purchaseOrders'), po);
  },

  followSeller: async (sellerId: string) => {
    const user = get().user;
    if (!user) {
      throw new Error('Please sign in to follow sellers.');
    }
    if (sellerId === get().seller?.id) {
      throw new Error('You cannot follow your own store.');
    }

    const firestore = ensureFirestore();
    const sellerRef = doc(firestore, 'sellers', sellerId);
    const followerRef = doc(firestore, 'sellers', sellerId, 'followers', user.id);

    const added = await runTransaction(firestore, async (transaction) => {
      const followerSnapshot = await transaction.get(followerRef);
      if (followerSnapshot.exists()) {
        return false;
      }

      transaction.set(followerRef, {
        userId: user.id,
        followedAt: serverTimestamp(),
      });
      transaction.update(sellerRef, {
        followerCount: increment(1),
      });
      return true;
    });

    if (added) await invalidatePublicStorefrontCache(sellerId);
    return added;
  },

  rateProduct: async (sellerId: string, productId: string, rating: number, review = '') => {
    const user = get().user;
    if (!user) {
      throw new Error('Please sign in to rate products.');
    }

    const firestore = ensureFirestore();
    const buyerOrdersQuery = query(collection(firestore, 'orders'), where('buyerId', '==', user.id));
    const sellerOrdersQuery = query(collection(firestore, 'sellers', sellerId, 'orders'), where('buyerId', '==', user.id));
    const [buyerOrders, sellerOrders] = await Promise.all([
      getDocs(buyerOrdersQuery),
      getDocs(sellerOrdersQuery),
    ]);
    const hasPurchased = [...buyerOrders.docs, ...sellerOrders.docs].some((orderDoc) =>
      orderContainsProduct(orderDoc.data(), sellerId, productId, orderDoc.ref.parent.parent?.id)
    );
    if (!hasPurchased) {
      throw new Error('You can review this product after purchasing it.');
    }

    const productRef = doc(firestore, 'sellers', sellerId, 'products', productId);
    const reviewRef = doc(firestore, 'sellers', sellerId, 'products', productId, 'reviews', user.id);

    const result = await runTransaction(firestore, async (transaction) => {
      const productSnapshot = await transaction.get(productRef);
      if (!productSnapshot.exists()) {
        throw new Error('Product not found.');
      }

      const reviewSnapshot = await transaction.get(reviewRef);
      const productData = productSnapshot.data();
      const previousRating = reviewSnapshot.exists() ? reviewSnapshot.data()?.rating || 0 : 0;
      const currentCount = productData.ratingCount ?? 0;
      const currentTotal = productData.ratingTotal ?? (productData.ratingAverage ? productData.ratingAverage * currentCount : 0);
      const newCount = reviewSnapshot.exists() ? currentCount : currentCount + 1;
      const newTotal = currentTotal - previousRating + rating;
      const newAverage = newCount > 0 ? newTotal / newCount : 0;

      transaction.set(reviewRef, {
        userId: user.id,
        rating,
        review,
        createdAt: serverTimestamp(),
      });
      transaction.update(productRef, {
        ratingAverage: newAverage,
        ratingCount: newCount,
        ratingTotal: newTotal,
      });

      return {
        ratingAverage: newAverage,
        ratingCount: newCount,
        ratingTotal: newTotal,
      };
    });

    return result;
  },

  sendMessage: async (customerId, text) => {
    const seller = get().seller;
    const user = get().user;
    if (!seller || !user) return;
    
    await addDoc(collection(ensureFirestore(), 'sellers', seller.id, 'messages'), {
        customerId,
        text,
        senderId: user.id,
        timestamp: new Date().toISOString(),
        read: false
    });
  },

  addStockAdjustment: async (adjustment) => {
    const seller = get().seller;
    const user = get().user;
    if (!seller || !user) throw new Error('Not authenticated');

    const productRef = doc(ensureFirestore(), 'sellers', seller.id, 'products', adjustment.productId);
    const adjustmentRef = doc(collection(ensureFirestore(), 'sellers', seller.id, 'stockAdjustments'));

    try {
        await runTransaction(ensureFirestore(), async (transaction) => {
            const productDoc = await transaction.get(productRef);
            if (!productDoc.exists()) {
                throw new Error("Product not found!");
            }

            const currentStock = productDoc.data().stock || 0;
            const change = adjustment.type === 'addition' ? adjustment.quantity : -adjustment.quantity;
            const newStock = currentStock + change;
            
            if (newStock < 0) {
                throw new Error("Stock cannot go below zero.");
            }
            
            transaction.update(productRef, { stock: newStock });

            transaction.set(adjustmentRef, {
                ...adjustment,
                date: new Date().toISOString(),
                userId: user.id,
            });
        });
    } catch (e: any) {
        const permissionError = new FirestorePermissionError({path: productRef.path, operation: 'update'}, e as Error);
        errorEmitter.emit('permission-error', permissionError);
        throw e;
    }
  },

  addPayoutMethod: async (methodData) => {
    const { seller } = get();
    if (!seller) {
      console.error("addPayoutMethod called without a seller.");
      return;
    }

    const payoutMethodsRef = collection(ensureFirestore(), 'sellers', seller.id, 'payoutMethods');
    
    let isFirstMethod = false;
    try {
      const querySnapshot = await getDocs(payoutMethodsRef);
      isFirstMethod = querySnapshot.empty;
    } catch (serverError: any) {
      const permissionError = new FirestorePermissionError({
        path: payoutMethodsRef.path,
        operation: 'read-list',
      }, serverError);
      errorEmitter.emit('permission-error', permissionError);
      return; 
    }
    
    const dataToAdd = {
        ...methodData,
        isDefault: isFirstMethod,
    };

    addDoc(payoutMethodsRef, dataToAdd)
        .catch((serverError: Error) => {
            const permissionError = new FirestorePermissionError({
                path: payoutMethodsRef.path,
                operation: 'create',
                requestResourceData: dataToAdd,
            }, serverError);
            errorEmitter.emit('permission-error', permissionError);
        });
  },

  removePayoutMethod: async (methodId: string) => {
      const { seller } = get();
      if (!seller) throw new Error("Seller not authenticated");
      
      const methodRef = doc(ensureFirestore(), 'sellers', seller.id, 'payoutMethods', methodId);
      await deleteDoc(methodRef);
  },

  setDefaultPayoutMethod: async (methodId: string) => {
      const { seller } = get();
      if (!seller) throw new Error("Seller not authenticated");
      
      const payoutMethodsRef = collection(ensureFirestore(), 'sellers', seller.id, 'payoutMethods');
      
      await runTransaction(ensureFirestore(), async (transaction) => {
          const snapshot = await getDocs(query(payoutMethodsRef));
          snapshot.forEach((doc) => {
              transaction.update(doc.ref, { isDefault: false });
          });
          
          const newDefaultRef = doc(ensureFirestore(), 'sellers', seller.id, 'payoutMethods', methodId);
          transaction.update(newDefaultRef, { isDefault: true });
      });
  },

  requestWithdrawal: async () => {
    throw new Error('Seller withdrawals are not available until Agora enables ledger-backed balances and provider payouts.');
  },
}));

export const useAuth = useAuthStore;
