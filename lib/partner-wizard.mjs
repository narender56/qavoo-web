export const consentVersion = 'kitchen-application-v1';
export const payoutMethods = { BANK:'Bank transfer', UPI:'UPI', LATER:'Choose after approval' };
export const helpTopics = { FSSAI:'FSSAI registration or licence', OTHER:'Other documents or setup' };
export const documentKinds = {
  OWNER_DOCUMENT:'Owner document', OWNER_PHOTO:'Owner photo', KITCHEN_PHOTO:'Kitchen photo',
  FSSAI_DOCUMENT:'FSSAI document', OTHER_DOCUMENT:'Other document',
};
export const maxDocuments = 4;
export const maxDocumentBytes = 512 * 1024;
export const maxApplicationDocumentBytes = 1024 * 1024;
export const maxMultipartBytes = maxApplicationDocumentBytes + 32 * 1024;
export const wizardDraftKey = 'qavoo.application.wizard.v1';

export function validPin(latitude, longitude) {
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

export function locationFields(mode, latitude, longitude) {
  if (mode === 'MANUAL' && !latitude && !longitude) return {locationMode:mode};
  if (mode !== 'PIN' || typeof latitude !== 'string' || typeof longitude !== 'string' ||
      !latitude.trim() || !longitude.trim() || !validPin(Number(latitude),Number(longitude))) return null;
  return {locationMode:mode,latitude:Number(latitude),longitude:Number(longitude)};
}

export const acceptsPdf = kind => kind !== 'OWNER_PHOTO' && kind !== 'KITCHEN_PHOTO';

export function documentProblem(kind, file, selected) {
  if (!Object.hasOwn(documentKinds,kind)) return 'Choose a document type.';
  if (selected.length >= maxDocuments) return 'You can attach up to four files.';
  if (!file || file.size < 1 || file.size > maxDocumentBytes) return 'Choose a file up to 512 KB.';
  if (selected.reduce((sum,item) => sum + item.size,0) + file.size > maxApplicationDocumentBytes) {
    return 'Keep selected files under 1 MB in total.';
  }
  const allowed = acceptsPdf(kind) ? /\.(pdf|jpe?g|png)$/i : /\.(jpe?g|png)$/i;
  if (!allowed.test(file.name)) return acceptsPdf(kind) ? 'Choose a PDF, JPG or PNG.' : 'Choose a JPG or PNG.';
  return '';
}

export function documentFormat(bytes) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'JPEG';
  if ([137,80,78,71,13,10,26,10].every((value,index) => bytes[index] === value)) return 'PNG';
  if ([37,80,68,70,45].every((value,index) => bytes[index] === value)) return 'PDF';
  return '';
}
