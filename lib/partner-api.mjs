import { serviceOrigin } from './service-origin.mjs';
import { responseData, responseStatus, workspaceMessage } from './workspace-status.mjs';
export { localOrigin } from './service-origin.mjs';
const errors = {
  COMMERCIAL_CHANGED: 'Refresh to check the latest setup status and available actions.',
  COMMERCIAL_INVALID: 'Check the setup action, reason and evidence details.',
  SETUP_EVIDENCE_MISMATCH: 'Use the exact original reference and amount, with a time from this attempt up to now.',
  SETUP_EVIDENCE_REUSED: 'The service already has a record with this evidence ID.',
  PRICING_INVALID: 'Check the setup totals, terms and current or future start time.',
  PRICING_CHANGED: 'Pricing has changed or a version is already scheduled. Refresh and review the current prices.',
  RENEWAL_CHANGED: 'Check the renewal attempt and amount. Refresh the current simulation.',
  PAYOUT_SNAPSHOT_CHANGED: 'Eligibility or the verified destination changed. Refresh and review the current batch.',
  PAYOUT_EVIDENCE_MISMATCH: 'Check the exact transfer reference, amount and UTC time. Use evidence from the original transfer or later.',
  PAYOUT_EVIDENCE_REUSED: 'This evidence or transfer reference has already been used.',
  STALE_PAYOUT: 'This payout changed. Refresh and review the latest stage.',
  PAYOUT_INDEPENDENT_APPROVAL: 'Another employee must approve this payout.',
  PAYOUT_DESTINATION_REQUIRED: 'Verify a destination before preparing a transfer.',
  PAYOUT_PENDING: 'Resolve the open payout for this kitchen first.',
  PAYOUT_CYCLE_CLOSED: 'This monthly payout cycle is already closed.',
  PAYOUT_EMPTY: 'No eligible orders or returned funds remain in this cycle.',
  STALE_CUSTOMER: "This account changed. Refresh and review the current notices.",
  INDEPENDENT_REVIEW_REQUIRED: "A different employee must review this decision.",
  SUPPORT_CONFLICT: "This case or setting changed. Refresh before continuing.",
  SUPPORT_INVALID: "Check the case details, selected action and response targets.",
  SUPPORT_NOT_FOUND: "Case unavailable. Refresh to see cases within your access.",
  APPLICANT_AUTH_INVALID: 'We could not verify access. Check the details or request another code.',
  APPLICANT_INPUT_INVALID: 'Check the application details and try again.',
  APPLICANT_CONFLICT: 'This application has changed. Refresh its status and check the available actions.',
  APPLICANT_OTP_LIMIT: 'Too many attempts. Try again later.',
  PARTNER_APPLICATION_INVALID: 'Check the kitchen details and try again.',
  PARTNER_APPLICATION_CONFLICT: 'An application already exists for these details. Contact Qavoo for help.',
  PARTNER_APPLICATION_CONSENT_REQUIRED: 'Review the current consent before submitting.',
  PARTNER_APPLICATION_DOCUMENT_INVALID: 'Check your sample document formats and sizes, or remove unsupported files.',
  PARTNER_APPLICATION_WIZARD_UNAVAILABLE: 'This application format is unavailable. Refresh to open the current form.',
  ONBOARDING_REQUEST_INVALID: 'Check the onboarding details and try again.',
  ONBOARDING_REQUEST_CONFLICT: 'This reference has already been used with different details. Reopen the form to start a new request.',
  REGISTRATION_PAUSED: 'New applications are paused. You can still track an existing application.',
  PARTNER_LOCATION_REQUEST_INVALID: 'Check the new address and map pin.',
  PARTNER_OPEN_ORDERS: 'Complete or resolve active paid orders before suspending this kitchen.',
  PARTNER_OPEN_PICKUPS: 'Complete outstanding pickups before changing this location.',
  STALE_SETUP: 'Kitchen setup changed. Refresh and retry.',
  PARTNER_VERIFICATION_REQUIRED: 'Record verification before approving this application.',
  PARTNER_APPEAL_INDEPENDENCE: 'A different reviewer must decide this appeal.',
  PARTNER_REVIEW_INVALID: 'Check the decision, map pin and reason.',
  PARTNER_REVIEW_CONFLICT: 'Check for an existing partner with this phone number or a previous decision. Refresh before continuing.',
  PARTNER_NOT_APPROVED: 'This kitchen is not approved.',
  PUBLICATION_CHANGED: 'The current policy or publication has changed. Refresh Publishing, then review the changes again.',
  PUBLICATION_INVALID: 'Check the values, scope, dates and staff reason for this change.',
  INTAKE_STATE_CHANGED: 'Intake changed while this form was open. Check its current state and review the action again.',
  INTAKE_REQUEST_REUSED: 'This action reference was already used. Check the current intake state before submitting a fresh review.',
  FLEET_CHANGED: 'This rider, offer or payout has changed. Check the latest details and try again.',
  FLEET_INVALID: 'Check the rider, action and required details.',
  RIDER_AUTH_INVALID: 'Could not verify access. Check your sign-in details.',
  HANDOFF_CODE_INVALID: 'The delivery code does not match.',
  HANDOFF_CODE_LOCKED: 'Too many code attempts. Try again after the lock expires.',
};

export async function partnerApi(path, body, session) {
  const origin = serviceOrigin();
  const route = path.split('?')[0];
  const admin = path.startsWith('/admin/');
  const unavailable = { status:502, error: admin || route.startsWith('/rider/')
    ? 'The service did not return a confirmed response. Check again shortly.'
    : 'The partner service is unavailable. Please try again.' };
  if (!origin) return unavailable;
  try {
    const response = await fetch(origin + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        ...((admin || route === '/partner/applicant' || route === '/rider/jobs') && session && { Authorization: 'Bearer ' + session }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
    const data = await responseData(response);
    if (response.ok && data && typeof data === 'object') return { data };
    const metadata = responseStatus(response,data);
    if (Object.hasOwn(errors, data?.code)) return { ...metadata,error:errors[data.code] };
    if (metadata.kind === 'busy') return { ...metadata,error:workspaceMessage(metadata) };
    if (admin && response.status >= 400 && response.status < 500) {
      const status = response.status;
      if (path === '/admin/settlements' && status === 409) return { status, error: 'The record changed or conflicts with earlier evidence. Refresh and verify the current stage, balance and references before trying again.' };
      if (path === '/admin/settlements' && status === 400) return { status, error: 'Check the order, amount, evidence reference and event time. No change was confirmed.' };
      if (status === 403) return { status, error: 'You do not have access to this action.' };
      if (status === 401) return { status, error: path.startsWith('/admin/auth/')
        ? 'Check your credentials or use a fresh code. Restart sign-in if your challenge expired.'
        : 'Your session has ended. Please sign in again.' };
      if (status === 404) return { status, error: 'Record unavailable. Refresh and check your access.' };
      return { status, error: data?.code?.startsWith('ADMIN_') && typeof data.message === 'string'
        ? data.message : 'Check your details and retry. Refresh if the record has changed.' };
    }
    if (path.startsWith('/rider/') && response.status >= 400 && response.status < 500) {
      return { status:response.status, error:response.status === 401 ? 'Check your sign-in details or sign in again.'
        : response.status === 403 ? 'This action is outside your rider access.'
        : 'Check the details and refresh your rider workspace before retrying.' };
    }
    return response.ok ? unavailable : {...metadata,error:unavailable.error};
  } catch {
    return unavailable;
  }
}
