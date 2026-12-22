export const businessTypes = { HOME_KITCHEN: 'Home kitchen', RESTAURANT: 'Restaurant', CLOUD_KITCHEN: 'Cloud kitchen', OTHER: 'Other' };
export const taxStatuses = { REGISTERED: 'Registered', NOT_REGISTERED: 'Not registered', NOT_APPLICABLE: 'Not applicable' };
export const applicationStages = {
  RECEIVED: 'Request received', WAITING_FSSAI: 'Waiting for FSSAI licence', SUBMITTED: 'Submitted', UNDER_REVIEW: 'Under review', INFORMATION_REQUIRED: 'Information required',
  VERIFICATION_PENDING: 'Verification pending', APPROVED: 'Approved', REJECTED: 'Rejected', APPEAL_PENDING: 'Appeal pending',
};
export const rejectionReasons = {
  DUPLICATE: 'Duplicate application', DOCUMENTS_UNVERIFIED: 'Unverified documents',
  OUTSIDE_COVERAGE: 'Outside service area', INCORRECT_DETAILS: 'Incorrect details', OTHER: 'Other',
};
// Request references are 8 digits. Older application references are UUIDs.
export const applicationReference = /^(?:[1-9]\d{7}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i;
export const documentKinds = {
  OWNER_DOCUMENT: 'Owner ID', OWNER_PHOTO: 'Owner photo', KITCHEN_PHOTO: 'Kitchen photo',
  FSSAI_DOCUMENT: 'FSSAI licence', OTHER_DOCUMENT: 'Other document',
};
export const documentFileBytes = 512 * 1024;
export const documentTotalBytes = 1024 * 1024;
const documentId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

// Forward only well-formed document uploads. The backend checks file contents.
export function documentUploads(value) {
  if (value === undefined) return [];
  const kinds = new Set();
  if (!Array.isArray(value) || value.length > Object.keys(documentKinds).length) return null;
  const documents = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || !Object.hasOwn(documentKinds, item.kind) || kinds.has(item.kind) ||
        typeof item.requestId !== 'string' || !documentId.test(item.requestId) ||
        typeof item.title !== 'string' || item.title.trim().length < 2 || item.title.length > 120 ||
        typeof item.base64 !== 'string' || !item.base64 || item.base64.length > Math.ceil(documentFileBytes / 3) * 4) return null;
    kinds.add(item.kind);
    documents.push({ requestId: item.requestId, kind: item.kind, title: item.title.trim(), base64: item.base64 });
  }
  return documents;
}
export const remedies = { CORRECT: 'Correct details', REAPPLY: 'Reapply', APPEAL: 'Request independent review' };
export const changeFields = ['name', 'email', 'kitchen', 'locality', 'cuisine', 'address', 'latitude', 'longitude',
  'mapLink', 'fssai', 'businessType', 'taxStatus'];
export function changedDetails(current, form) {
  const values = {};
  for (const key of changeFields) {
    if (!form.has(key)) continue;
    const value = form.get(key).trim();
    if (key === 'longitude' || key === 'latitude') continue;
    if (value !== (current[key] ?? '')) values[key] = value;
  }
  if (form.has('latitude') && form.has('longitude')) {
    const latitude = form.get('latitude').trim();
    const longitude = form.get('longitude').trim();
    if (!!latitude !== !!longitude) return { error: 'Enter both map coordinates.' };
    if (values.address || latitude !== String(current.latitude ?? '') || longitude !== String(current.longitude ?? '')) {
      values.latitude = latitude ? Number(latitude) : null;
      values.longitude = longitude ? Number(longitude) : null;
    }
  }
  return { values };
}

// Reapply just the applicant's edits over the refreshed record. Treat address
// and pin as one unit so edits never silently point at a different location.
export function recoverApplicationDraft(original, latest, mode, form) {
  const permitted = { CORRECT: latest.canCorrect, REAPPLY: latest.canReapply, APPEAL: latest.canAppeal };
  if (!permitted[mode]) return null;
  if (mode === 'APPEAL') return { reason: form.get('reason') };
  const draft = Object.fromEntries(form);
  const fields = { ...latest.fields };
  const conflicts = [];
  const location = ['latitude', 'longitude', 'address', 'mapLink'];
  const differs = (a, b) => String(a ?? '').trim() !== String(b ?? '').trim();
  const addressEdited = location.some(key => Object.hasOwn(draft, key) && differs(original.fields[key], draft[key]));
  for (const key of changeFields) {
    if (!Object.hasOwn(draft, key)) continue;
    if (!differs(original.fields[key], draft[key]) && !(addressEdited && location.includes(key))) continue;
    if (differs(original.fields[key], latest.fields[key]) && differs(latest.fields[key], draft[key])) {
      conflicts.push({ key, latest: latest.fields[key], draft: draft[key] });
    }
    fields[key] = draft[key];
  }
  return { fields, conflicts };
}
