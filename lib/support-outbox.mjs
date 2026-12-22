import { accountDeletionTopic, topicCodes } from './contact-topics.mjs';
import { partnerApi } from './partner-api.mjs';

// Read the original stored fields on every attempt. A retried form cannot
// replace an earlier message, claim an account or supply privileged fields.
export function contactBody({ id, fields }) {
  const deletion = fields.topic === accountDeletionTopic;
  return {
    requestId: id,
    name: fields.name,
    email: fields.email,
    topic: deletion ? 'DELETE_ACCOUNT' : topicCodes[fields.topic],
    message: deletion ? 'Request to delete my account and associated personal data.' : fields.message,
    ...(fields.phone && { phone: '+91' + fields.phone }),
    ...(fields.app && { app: fields.app === 'Qavoo Partner' ? 'partner' : 'customer' }),
  };
}

export async function forwardContacts(store, id) {
  const rows = store.pendingContacts(id, id ? 1 : 10);
  await Promise.all(rows.map(async row => {
    const { data } = await partnerApi('/support/contact', contactBody(row));
    const valid = typeof data?.id === 'string' && data.id && data.status === 'RECEIVED';
    // People quote the short number. Older services return only the ID.
    store.recordAttempt(row.id, valid ? String(data.number ?? data.id) : null);
  }));
  return store.pendingCount();
}
