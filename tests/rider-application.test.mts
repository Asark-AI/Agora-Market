import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canResubmitRiderApplication, missingMandatoryRiderRequirements, RIDER_DOCUMENT_MAX_BYTES, validateRiderDocumentBytes } from '../src/lib/rider-application.ts';

test('only rejected or correction-requested rider applications may be resubmitted', () => {
  assert.equal(canResubmitRiderApplication('rejected'), true);
  assert.equal(canResubmitRiderApplication('changes_requested'), true);
  assert.equal(canResubmitRiderApplication('pending'), false);
  assert.equal(canResubmitRiderApplication('under_review'), false);
  assert.equal(canResubmitRiderApplication('approved'), false);
});

test('approval readiness requires every enabled mandatory document to be accepted', () => {
  const requirements = [
    { id: 'configured-a', label: 'Business-defined A', enabled: true, required: true },
    { id: 'configured-b', label: 'Business-defined B', enabled: true, required: true },
    { id: 'optional', label: 'Optional', enabled: true, required: false },
    { id: 'disabled', label: 'Disabled', enabled: false, required: true },
  ];
  const documents = [
    { requirementId: 'configured-a', status: 'accepted' },
    { requirementId: 'configured-b', status: 'pending' },
  ];
  assert.deepEqual(missingMandatoryRiderRequirements(requirements, documents).map(({ id }) => id), ['configured-b']);
  assert.deepEqual(missingMandatoryRiderRequirements(requirements, [
    ...documents,
    { requirementId: 'configured-b', status: 'accepted' },
  ]), []);
});

test('an empty checklist does not invent mandatory documents', () => {
  assert.deepEqual(missingMandatoryRiderRequirements([], []), []);
});

test('document upload validation enforces file signatures, supported content types, and the size cap', () => {
  assert.equal(validateRiderDocumentBytes('application/pdf', new TextEncoder().encode('%PDF-1.7 sample')), true);
  assert.equal(validateRiderDocumentBytes('image/png', new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])), true);
  assert.equal(validateRiderDocumentBytes('image/jpeg', new TextEncoder().encode('%PDF-1.7 sample')), false);
  assert.equal(validateRiderDocumentBytes('application/octet-stream', new TextEncoder().encode('%PDF-1.7 sample')), false);
  assert.equal(validateRiderDocumentBytes('application/pdf', new Uint8Array(RIDER_DOCUMENT_MAX_BYTES + 1)), false);
});
