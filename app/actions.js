'use server';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { hostedWebsite } from '../lib/service-origin.mjs';
import { acceptedKitchenRules, kitchenTermsVersion } from '../lib/kitchen-terms.mjs';
import { contactBody, forwardContacts } from '../lib/support-outbox.mjs';
import { partnerApi } from '../lib/partner-api.mjs';
import { publishedSite, registrationNotice } from '../lib/published-site.mjs';
import { formPath, openSubmissions, submissionIdPattern, validateSubmission } from '../lib/submissions.mjs';

export async function submitEnquiry(path, deleteAccount, previous, fields) {
  if (!formPath(path) || (deleteAccount && path !== '/contact')) throw new Error('Unknown enquiry form');

  const { errors, values } = validateSubmission(path, fields, { deleteAccount });
  const submissionId = submissionIdPattern.test(values.submissionId) ? values.submissionId : randomUUID();
  const nextState = { errors, values, submissionId, revision: randomUUID(),
    ...(submissionIdPattern.test(previous?.verificationReset ?? '') && { verificationReset: previous.verificationReset }) };
  if (errors.length) return nextState;

  if (path === '/partner') {
    const {name,email,phone,kitchen,locality,helpTopic,helpNote} = values;
    const proof = fields.get('phoneProof');
    const {data,error,code} = await partnerApi('/partner/onboarding-requests', {
      requestId:submissionId,source:'web',consent:true,name,phone:'+91'+phone,kitchen,locality,
      ...(typeof proof === 'string' && /^[a-f0-9]{64}$/i.test(proof) && { phoneProof: proof }),
      kitchenTermsVersion,kitchenRules:acceptedKitchenRules,
      ...(email && {email}),
      ...((helpTopic || helpNote) && {help:{topic:helpTopic || 'OTHER',...(helpNote && {note:helpNote})}}),
    });
    if (code === 'REGISTRATION_PAUSED') return { ...nextState, errors:[registrationNotice(await publishedSite())] };
    if (code === 'ONBOARDING_PHONE_PROOF_REQUIRED') {
      return { ...nextState, verificationReset: randomUUID(), errors: ['We need to confirm your mobile number. Press Sign up to get an OTP.'] };
    }
    if (data?.status !== 'RECEIVED' || !submissionIdPattern.test(data.id ?? '')) {
      return { ...nextState, errors:[error || 'We could not confirm submission. Please try again.'] };
    }
    // Staff search by the short reference. Older services return only the ID.
    return {reference:/^[1-9]\d{7}$/.test(data.reference ?? '') ? data.reference : data.id};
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
