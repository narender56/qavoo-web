'use server';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { hostedWebsite } from '../lib/service-origin.mjs';
import { contactBody, forwardContacts } from '../lib/support-outbox.mjs';
import { partnerApi } from '../lib/partner-api.mjs';
import { formPath, openSubmissions, submissionIdPattern, validateSubmission } from '../lib/submissions.mjs';

export async function submitEnquiry(path, deleteAccount, previous, fields) {
  if (!formPath(path)) throw new Error('Unknown enquiry form');

  const { errors, values } = validateSubmission(path, fields, { deleteAccount });
  const submissionId = submissionIdPattern.test(values.submissionId) ? values.submissionId : randomUUID();
  const nextState = { errors, values, submissionId, revision: randomUUID() };
  if (errors.length) return nextState;

  if (hostedWebsite()) {
    const { data } = await partnerApi('/support/contact', contactBody({ id:submissionId, fields:values }));
    if (data?.status !== 'RECEIVED' || typeof data.id !== 'string' || !data.id)
      return { ...nextState, errors:['We could not confirm receipt. Retry this form to keep the same reference.'] };
    redirect(`${path}?received=${submissionId}`);
  }
  let store;
  try {
    store = openSubmissions();
    if (!store.add(path, values)) {
      return {
        ...nextState,
        errors: ['Open a new form and retry.'],
        submissionId: randomUUID(),
      };
    }
    await forwardContacts(store, submissionId);
  } catch (error) {
    console.error('Unable to save Qavoo enquiry:', error.code ?? error.name);
    return { ...nextState, errors: ['We couldn’t save your submission. Please try again.'] };
  } finally {
    store?.close();
  }

  redirect(`${path}?received=${submissionId}`);
}
