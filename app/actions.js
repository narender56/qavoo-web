'use server';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { formPath, openSubmissions, submissionIdPattern, validateSubmission } from '../lib/submissions.mjs';

export async function submitEnquiry(path, deleteAccount, _previous, fields) {
  if (!formPath(path) || (deleteAccount && path !== '/contact')) throw new Error('Unknown enquiry form');

  const { errors, values } = validateSubmission(path, fields, { deleteAccount });
  const submissionId = submissionIdPattern.test(values.submissionId) ? values.submissionId : randomUUID();
  const nextState = { errors, values, submissionId, revision: randomUUID() };
  if (errors.length) return nextState;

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
  } catch (error) {
    console.error('Unable to save Qavoo enquiry:', error.code ?? error.name);
    return { ...nextState, errors: ['We couldn’t save your submission. Please try again.'] };
  } finally {
    store?.close();
  }

  redirect(`${path}?received=${submissionId}`);
}
