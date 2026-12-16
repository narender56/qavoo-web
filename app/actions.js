'use server';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { hostedWebsite } from '../lib/service-origin.mjs';
import { contactBody, forwardContacts } from '../lib/support-outbox.mjs';
import { partnerApi } from '../lib/partner-api.mjs';
import { acceptingApplications, publishedSite, registrationNotice } from '../lib/published-site.mjs';
import { formPath, openSubmissions, submissionIdPattern, validateSubmission } from '../lib/submissions.mjs';

export async function submitEnquiry(path, deleteAccount, _previous, fields) {
  if (!formPath(path) || (deleteAccount && path !== '/contact')) throw new Error('Unknown enquiry form');

  const { errors, values } = validateSubmission(path, fields, { deleteAccount });
  const submissionId = submissionIdPattern.test(values.submissionId) ? values.submissionId : randomUUID();
  const nextState = { errors, values, submissionId, revision: randomUUID() };
  if (errors.length) return nextState;

  if (path === '/partner') {
    const site = await publishedSite();
    if (!acceptingApplications(site)) return { ...nextState, errors:[registrationNotice(site)] };
    const { name, email, phone, kitchen, cuisine, locality, address, mapLink, fssai } = values;
    const { data, error } = await partnerApi('/partner/applications', {
      requestId: submissionId, source: 'web', consent: true,
      name, email, phone: '+91' + phone, kitchen, cuisine, locality, address,
      ...(values.businessType && { businessType: values.businessType }),
      ...(values.taxStatus && { taxStatus: values.taxStatus }),
      ...(mapLink && { mapLink }), ...(fssai && { fssai }),
    });
    if (data?.status !== 'PENDING' || typeof data.id !== 'string' || !data.id) {
      return { ...nextState, errors: [error || 'We could not confirm submission. Please try again.'] };
    }
    return { reference: data.id };
  }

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
