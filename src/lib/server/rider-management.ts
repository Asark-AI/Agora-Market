import 'server-only';

import type { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedMarketplaceOtp } from '@/lib/server/admin-auth';
import { trustedAppOrigin } from '@/lib/server/trusted-app-origin';
import { RIDER_DOCUMENT_CONTENT_TYPES, RIDER_DOCUMENT_MAX_BYTES, type RiderDocumentContentType, validateRiderDocumentBytes } from '@/lib/rider-application';

export { RIDER_DOCUMENT_CONTENT_TYPES, RIDER_DOCUMENT_MAX_BYTES, validateRiderDocumentBytes };
export type { RiderDocumentContentType };

export type RiderRequirement = {
  id: string;
  label: string;
  required: boolean;
  enabled: boolean;
};

export type RiderDocument = {
  id: string;
  requirementId: string;
  originalName: string;
  contentType: RiderDocumentContentType;
  size: number;
  status: 'pending' | 'accepted' | 'rejected' | 'replacement_required';
  reviewReason?: string;
  submittedAt: Date;
  reviewedAt?: Date;
  storagePath: string;
};

export class RiderRequestError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = 'RiderRequestError';
  }
}

export function assertSameAppOrigin(request: Request) {
  const origin = trustedAppOrigin(process.env.AGORA_APP_URL, process.env.NODE_ENV === 'production');
  if (!origin || request.headers.get('origin') !== origin) {
    throw new RiderRequestError('This request origin is not allowed.', 403);
  }
}

export async function requireRiderIdentity(request: Request): Promise<DecodedIdToken> {
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) throw new RiderRequestError('Authentication is required.', 401);
  let identity: DecodedIdToken;
  try {
    identity = await getAdminAuth().verifyIdToken(authorization.slice(7), true);
  } catch {
    throw new RiderRequestError('Authentication is required.', 401);
  }
  if (identity.role === 'super_admin' || identity.superAdmin === true) {
    throw new RiderRequestError('Super Admin accounts cannot access Rider Center.', 403);
  }
  if (!hasCompletedMarketplaceOtp(identity)) {
    throw new RiderRequestError('Complete Agora email verification before accessing rider features.', 403);
  }
  if (identity.email_verified !== true) throw new RiderRequestError('Verify your email before accessing rider features.', 403);
  return identity;
}

export function normalizeRiderName(value: unknown) {
  return (typeof value === 'string' ? value : '').trim().replace(/\s+/g, ' ').slice(0, 100);
}

export function riderSearchPrefixes(...values: string[]) {
  const prefixes = new Set<string>();
  for (const value of values) {
    const wholeValue = value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').slice(0, 40);
    for (let index = 1; index <= wholeValue.length; index += 1) prefixes.add(wholeValue.slice(0, index));
    const tokens = value.toLowerCase().normalize('NFKD').split(/\s+/);
    for (const token of tokens) {
      const normalized = token.replace(/[^a-z0-9]/g, '').slice(0, 40);
      for (let index = 1; index <= normalized.length; index += 1) prefixes.add(normalized.slice(0, index));
    }
  }
  return [...prefixes];
}

export function validateRiderApplication(input: Record<string, unknown>) {
  const name = normalizeRiderName(input.name);
  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  const vehicleType = typeof input.vehicleType === 'string' ? input.vehicleType : '';
  const vehicleRegistration = typeof input.vehicleRegistration === 'string' ? input.vehicleRegistration.trim().toUpperCase() : '';
  if (name.length < 2 || name.length > 100) throw new RiderRequestError('Enter your full name (2–100 characters).');
  if (phone.length < 7 || phone.length > 40 || !/^[+0-9().\-\s]+$/.test(phone)) {
    throw new RiderRequestError('Enter a valid phone number using digits and standard phone punctuation.');
  }
  if (!['motorcycle', 'car', 'van', 'bicycle', 'other'].includes(vehicleType)) {
    throw new RiderRequestError('Choose a valid vehicle type.');
  }
  if (vehicleRegistration.length < 2 || vehicleRegistration.length > 40 || /[<>]/.test(vehicleRegistration)) {
    throw new RiderRequestError('Enter a valid vehicle registration (2–40 characters).');
  }
  return { name, phone, vehicleType, vehicleRegistration };
}

export function riderStatus(data: FirebaseFirestore.DocumentData | undefined) {
  return typeof data?.status === 'string' ? data.status : 'unknown';
}

export function publicRiderProfile(data: FirebaseFirestore.DocumentData | undefined) {
  if (!data) return null;
  const submittedAt = data.submittedAt?.toDate?.() || data.submittedAt;
  const updatedAt = data.updatedAt?.toDate?.() || data.updatedAt;
  return {
    userId: data.userId,
    name: data.name || '',
    status: data.status || 'pending',
    documentVerificationStatus: data.documentVerificationStatus || 'unconfigured',
    accountStatus: data.accountStatus || (data.status === 'approved' ? 'active' : data.status === 'suspended' ? 'suspended' : 'pending'),
    riderType: data.riderType,
    storeId: data.storeId || null,
    isOnline: data.isOnline === true,
    phone: data.phone || '',
    vehicleType: data.vehicleType || null,
    vehicleRegistration: data.vehicleRegistration || null,
    submittedAt: submittedAt instanceof Date ? submittedAt.toISOString() : submittedAt || null,
    updatedAt: updatedAt instanceof Date ? updatedAt.toISOString() : updatedAt || null,
    correctionReason: data.correctionReason || null,
    rejectionReason: data.rejectionReason || null,
    serviceZone: data.serviceZone || null,
    documents: Array.isArray(data.documents)
      ? data.documents.map((document: RiderDocument) => ({
        id: document.id,
        requirementId: document.requirementId,
        originalName: document.originalName,
        contentType: document.contentType,
        size: document.size,
        status: document.status,
        reviewReason: document.reviewReason || null,
        submittedAt: document.submittedAt instanceof Date ? document.submittedAt.toISOString() : document.submittedAt,
        reviewedAt: document.reviewedAt instanceof Date ? document.reviewedAt.toISOString() : document.reviewedAt || null,
      }))
      : [],
    reviewHistory: Array.isArray(data.reviewHistory)
      ? data.reviewHistory.map((entry: Record<string, unknown>) => ({
        action: entry.action,
        reason: entry.reason,
        at: entry.at instanceof Date ? entry.at.toISOString() : entry.at,
      }))
      : [],
  };
}

export async function getRiderRequirements(): Promise<RiderRequirement[]> {
  const snapshot = await getAdminDb().collection('systemSettings').doc('riderVerification').get();
  return parseRiderRequirements(snapshot.data()?.requirements);
}

export function parseRiderRequirements(value: unknown): RiderRequirement[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('Rider verification requirements are misconfigured.');
  return value.map((item) => {
    if (!item || typeof item.id !== 'string' || typeof item.label !== 'string'
      || typeof item.required !== 'boolean' || typeof item.enabled !== 'boolean'
      || !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(item.id) || item.label.trim().length < 2 || item.label.length > 100) {
      throw new Error('Rider verification requirements are misconfigured.');
    }
    return { id: item.id, label: item.label.trim(), required: item.required, enabled: item.enabled };
  });
}

export function validateRequirements(value: unknown): RiderRequirement[] {
  if (!Array.isArray(value) || value.length > 30) throw new RiderRequestError('Provide no more than 30 verification requirements.');
  const ids = new Set<string>();
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new RiderRequestError('Each verification requirement must be an object.');
    const record = item as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.trim().toLowerCase() : '';
    const label = typeof record.label === 'string' ? record.label.trim() : '';
    if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(id) || id === 'supporting_document' || ids.has(id)) throw new RiderRequestError('Requirement IDs must be unique, non-reserved, and use letters, numbers, underscores, or hyphens.');
    if (label.length < 2 || label.length > 100) throw new RiderRequestError('Requirement labels must be 2–100 characters.');
    ids.add(id);
    return { id, label, required: record.required === true, enabled: record.enabled !== false };
  });
}
