export const businessTypes = { HOME_KITCHEN: 'Home kitchen', RESTAURANT: 'Restaurant', CLOUD_KITCHEN: 'Cloud kitchen', OTHER: 'Other' };
export const taxStatuses = { REGISTERED: 'Registered', NOT_REGISTERED: 'Not registered', NOT_APPLICABLE: 'Not applicable' };
export const applicationStages = {
  SUBMITTED: 'Submitted', UNDER_REVIEW: 'Under review', INFORMATION_REQUIRED: 'Information required',
  VERIFICATION_PENDING: 'Verification pending', APPROVED: 'Approved', REJECTED: 'Rejected', APPEAL_PENDING: 'Appeal pending',
};
export const rejectionReasons = {
  DUPLICATE: 'Duplicate application', DOCUMENTS_UNVERIFIED: 'Unverified documents',
  OUTSIDE_COVERAGE: 'Outside service area', INCORRECT_DETAILS: 'Incorrect details', OTHER: 'Other',
};
export const remedies = { CORRECT: 'Correct details', REAPPLY: 'Reapply', APPEAL: 'Request independent review' };
export const changeFields = ['name', 'email', 'kitchen', 'locality', 'cuisine', 'address', 'latitude', 'longitude',
  'mapLink', 'fssai', 'businessType', 'taxStatus'];
const draftFields = ['name', 'email', 'phone', 'kitchen', 'locality', 'cuisine', 'address', 'mapLink', 'businessType', 'taxStatus', 'pickupNotes'];
export const draftKey = 'qavoo.application.draft';
export function draftValues(data) {
  return Object.fromEntries(draftFields.filter(key => typeof data[key] === 'string').map(key => [key, data[key]]));
}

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
