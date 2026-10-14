export type RiderDocumentRequirement = {
  id: string;
  label: string;
  required: boolean;
  enabled: boolean;
};

export type RiderDocumentReviewState = {
  requirementId: string;
  status: string;
};

export const RIDER_DOCUMENT_MAX_BYTES = 4 * 1024 * 1024;
export const RIDER_DOCUMENT_CONTENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export type RiderDocumentContentType = typeof RIDER_DOCUMENT_CONTENT_TYPES[number];

export function canResubmitRiderApplication(status: string) {
  return status === 'rejected' || status === 'changes_requested';
}

export function missingMandatoryRiderRequirements(
  requirements: RiderDocumentRequirement[],
  documents: RiderDocumentReviewState[],
) {
  return requirements.filter((requirement) =>
    requirement.enabled
    && requirement.required
    && !documents.some((document) => document.requirementId === requirement.id && document.status === 'accepted')
  );
}

export function validateRiderDocumentBytes(contentType: string, bytes: Uint8Array): contentType is RiderDocumentContentType {
  if (bytes.byteLength < 1 || bytes.byteLength > RIDER_DOCUMENT_MAX_BYTES) return false;
  if (contentType === 'application/pdf') return new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-';
  if (contentType === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (contentType === 'image/png') return bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71
    && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10;
  if (contentType === 'image/webp') return new TextDecoder().decode(bytes.subarray(0, 4)) === 'RIFF'
    && new TextDecoder().decode(bytes.subarray(8, 12)) === 'WEBP';
  return false;
}
