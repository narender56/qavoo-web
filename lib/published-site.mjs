import { cache } from 'react';
import { partnerApi } from './partner-api.mjs';

const textFields = [
  'serviceCities', 'registrationMessage', 'officeAddress', 'faqContent',
  'generalTerms', 'paymentTerms', 'privacyWebsite', 'privacyCustomer', 'privacyPartner',
  'publicPlanTitle', 'publicPlanDescription', 'bannerTitle', 'bannerMessage', 'bannerLinkLabel',
  'maintenanceMessage', 'deletionMessage',
  'verificationDocuments',
];
const flags = ['registrationEnabled', 'maintenanceEnabled', 'deliveryPartnersEnabled'];
const defaults = { cancelSeconds:30, decisionMinutes:2, refundHours:72, settlementDay:1 };
const stores = {
  customerAndroidUrl: 'play.google.com',
  partnerAndroidUrl: 'play.google.com',
  customerIosUrl: 'apps.apple.com',
  partnerIosUrl: 'apps.apple.com',
};

export function safeLink(value, host) {
  if (typeof value !== 'string' || !value || value.length > 2000 || /[\s\\]/u.test(value)) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && (!host || url.hostname === host)
      ? url.href : '';
  } catch {
    return '';
  }
}

export function websiteValues(payload) {
  const source = payload?.values;
  if (!source || typeof source !== 'object') return {};
  const output = {};
  for (const key of textFields) {
    if (typeof source[key] === 'string' && source[key].trim()) output[key] = source[key].trim();
  }
  for (const key of flags) {
    if (typeof source[key] === 'boolean') output[key] = source[key];
  }
  for (const key of Object.keys(defaults)) {
    if (Number.isSafeInteger(source[key]) && source[key] >= 0) output[key] = source[key];
  }
  for (const [key, host] of Object.entries(stores)) {
    const value = safeLink(source[key], host);
    if (value) output[key] = value;
  }
  const banner = safeLink(source.bannerLink);
  if (banner) output.bannerLink = banner;
  if (typeof source.contactEmail === 'string' &&
      source.contactEmail.length <= 254 && /^[\w.%+-]+@[\w.-]+\.[a-z]{2,}$/i.test(source.contactEmail)) {
    output.contactEmail = source.contactEmail;
  }
  return output;
}

export const publishedSite = cache(async () => {
  const { data } = await partnerApi('/published');
  return websiteValues(data);
});

export function sectionsFromText(value) {
  if (!value) return [];
  const sections = value.trim().split(/\r?\n[\t ]*\r?\n+/).map(block => {
    const [heading, ...lines] = block.split(/\r?\n/);
    return [heading.trim(), lines.join('\n').trim()];
  });
  return sections.every(([heading, body]) => heading && body) ? sections : [];
}

export function withPublishedPolicy(policy, value) {
  if (!value) return policy;
  const sections = sectionsFromText(value);
  return { ...policy, sections: sections.length ? sections : [[policy.title, value]] };
}

export function cityNames(value) {
  return [...new Set((value || '').split(/\r?\n/).map(city => city.trim()).filter(Boolean))];
}

export const acceptingApplications = site => site.registrationEnabled !== false && site.maintenanceEnabled !== true;

export function verificationChecklist(value) {
  return [...new Set((value || '').split(',').map(item => item.trim()).filter(Boolean))];
}

export function registrationNotice(site) {
  if (site.maintenanceEnabled) return site.maintenanceMessage || 'New applications will resume after maintenance.';
  return site.registrationMessage || 'New kitchen applications are currently paused. Already applied? Log in to the Qavoo Partner app to see your status.';
}

export function withOperationalDefaults(sections, site) {
  const truth = { ...defaults, ...site };
  const day = truth.settlementDay;
  return sections.map(([title, body]) => [title, body
    .replaceAll('2 minutes', truth.decisionMinutes + (truth.decisionMinutes === 1 ? ' minute' : ' minutes'))
    .replaceAll('30 seconds', truth.cancelSeconds + (truth.cancelSeconds === 1 ? ' second' : ' seconds'))
    .replaceAll('30-second', truth.cancelSeconds + '-second')
    .replaceAll('72 hours', truth.refundHours + (truth.refundHours === 1 ? ' hour' : ' hours'))
    .replaceAll('of initiation', 'of provider acknowledgement')
    .replaceAll('first calendar day of each month', day === 1 ? 'first calendar day of each month' : 'day ' + day + ' of each month')]);
}
