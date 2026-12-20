import { NextResponse } from 'next/server';
import { hostedWebsite, workspaceRequest } from '../../../../lib/service-origin.mjs';
import { partnerApi } from '../../../../lib/partner-api.mjs';
import { submissionIdPattern, validateSubmission } from '../../../../lib/submissions.mjs';
import {
  acceptsPdf, consentVersion, documentFormat, documentKinds, documentProblem, helpTopics, locationFields,
  maxDocuments, maxMultipartBytes, payoutMethods,
} from '../../../../lib/partner-wizard.mjs';

function reply(body,status = 200) {
  return NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
}

async function boundedForm(request) {
  const type = request.headers.get('content-type');
  const length = Number(request.headers.get('content-length'));
  if (!type?.startsWith('multipart/form-data;') || length > maxMultipartBytes || !request.body) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxMultipartBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new Response(Buffer.concat(chunks,total),{headers:{'Content-Type':type}}).formData();
}

export async function POST(request) {
  if (hostedWebsite()) return reply({errors:['This application form is unavailable.']},404);
  if (!workspaceRequest(request)) return reply({errors:['Open this form on the Qavoo website.']},403);
  if (Number(request.headers.get('content-length')) > maxMultipartBytes) {
    return reply({errors:['The application is too large. Check your selected files.']},413);
  }
  const fields = await boundedForm(request).catch(() => null);
  if (!fields) return reply({errors:['The application is too large or could not be read. Check your selected files.']},400);
  // The backend checks the submission key before applying a newly paused intake.
  const {errors,values} = validateSubmission('/partner',fields);
  const location = locationFields(fields.get('locationMode'),fields.get('latitude'),fields.get('longitude'));
  if (!location) errors.push('Confirm a map location or choose manual address entry.');
  const payoutMethod = fields.get('payoutMethod');
  if (typeof payoutMethod !== 'string' || !Object.hasOwn(payoutMethods,payoutMethod)) errors.push('Choose a payout method or set it up later.');
  if (fields.get('consentVersion') !== consentVersion) errors.push('Review the current consent before submitting.');
  const topic = fields.get('helpTopic') || '';
  const note = fields.get('helpNote') || '';
  if (typeof topic !== 'string' || (topic && !Object.hasOwn(helpTopics,topic)) || typeof note !== 'string' || note.length > 500 || (note && !topic)) {
    errors.push('Check the help topic and keep the note under 500 characters.');
  }
  const files = fields.getAll('documents');
  const metadata = fields.getAll('documentMetadata');
  if (files.length > maxDocuments || metadata.length !== files.length) errors.push('Check the selected documents.');
  if (errors.length) return reply({errors},400);

  const documents = [];
  const selected = [];
  for (const [index,file] of files.entries()) {
    let details;
    try { details = JSON.parse(metadata[index]); } catch { details = null; }
    const {kind,requestId} = details ?? {};
    if (!Object.hasOwn(documentKinds,kind) || typeof requestId !== 'string' || !submissionIdPattern.test(requestId) ||
        documents.some(item => item.requestId === requestId) || !(file instanceof File)) {
      return reply({errors:['Check the selected documents.']},400);
    }
    const problem = documentProblem(kind,file,selected);
    if (problem) return reply({errors:[problem]},400);
    const bytes = Buffer.from(await file.arrayBuffer());
    const format = documentFormat(bytes);
    if (!format || (!acceptsPdf(kind) && format === 'PDF')) return reply({errors:[`Choose a supported file for ${documentKinds[kind].toLowerCase()}.`]},400);
    documents.push({requestId,kind,title:documentKinds[kind],base64:bytes.toString('base64')});
    selected.push(file);
  }

  const {submissionId,name,email,phone,kitchen,cuisine,locality,address,businessType,taxStatus,fssai} = values;
  const {data,error,status} = await partnerApi('/partner/applications',{
    name,email,phone:'+91'+phone,kitchen,cuisine,locality,address,businessType,taxStatus,
    requestId:submissionId,source:'web',consent:true,wizardVersion:1,consentVersion,payoutMethod,...location,
    ...(fssai && {fssai}), ...(topic && {help:{topic,...(note.trim() && {note:note.trim()})}}),
    ...(documents.length && {documents}),
  });
  if (data?.status !== 'PENDING' || typeof data.id !== 'string' || !data.id) {
    return reply({errors:[error || 'Submission could not be confirmed. Retry to check the same application.']},status >= 400 && status < 600 ? status : 502);
  }
  const receiptDelivery = ['QUEUED','SAVED_TO_LOCAL_INBOX'].includes(data.receiptDelivery) ? data.receiptDelivery : 'UNAVAILABLE';
  return reply({reference:data.id,receiptDelivery},201);
}
