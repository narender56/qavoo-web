import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createServer as createBackend } from 'node:http';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { acceptedKitchenRules, kitchenTerms, kitchenTermsVersion } from '../lib/kitchen-terms.mjs';
import { openSubmissions } from '../lib/submissions.mjs';

let server;
let origin;
let testDirectory;
let databasePath;
const applicationId = randomUUID();
const requests = [];
const contactId = randomUUID();
let apiError;
let overload;
let published;
let verifyOnboardingPhone = false;
const onboardingId = randomUUID();
const onboardingReference = '48201736';
const onboardingChallenge = randomBytes(32).toString('hex');
const onboardingPhoneProof = randomBytes(32).toString('hex');
const api = createBackend(async (req, res) => {
  let payload = '';
  for await (const chunk of req) payload += chunk;
  requests.push({ path: req.url, auth: req.headers.authorization, body: payload && JSON.parse(payload) });
  res.setHeader('content-type', 'application/json');
  if (overload) {
    res.statusCode = overload.status;
    res.setHeader('content-type','text/html');
    res.setHeader('retry-after','17');
    res.end('<h1>Gateway test response</h1>');
  } else if (apiError) {
    res.statusCode = 409;
    res.end(JSON.stringify({ code: apiError, message: 'Sensitive backend detail' }));
  } else if (req.url === '/published') {
    res.end(JSON.stringify(published ?? {values:{},versions:{}}));
  } else if (req.url === '/capabilities') {
    res.end(JSON.stringify({features:['partnerOnboardingRequests',
      ...(verifyOnboardingPhone ? ['onboardingPhoneVerification'] : [])]}));
  } else if (req.url === '/commercial/plans') {
    res.end(JSON.stringify({ termsVersion:'pricing-test-v2', terms:'Restricted staff copy', effectiveAt:'2026-03-01T00:00:00Z',
      gstBasisPoints:500, platformFeePaise:550, kitchenCommissionBasisPoints:500, joiningFeePaise:249900, joiningFeeNowPaise:0, offers:[
        { id:'LAUNCH', setupPaise:0,monthlyPaise:0,totalPaise:0,taxPaise:0 },
        { id:'ASSISTED',name:'Private service offer',totalPaise:49900 },
      ] }));
  } else if (req.url === '/support/contact') {
    res.end(JSON.stringify({ id:contactId, status:'RECEIVED' }));
  } else if (req.url === '/partner/onboarding-verification') {
    const body = JSON.parse(payload);
    if (body.action === 'SEND_CODE' && body.phone === '+919876543214') {
      res.statusCode = 429;
      res.setHeader('retry-after','17');
      res.end(JSON.stringify({code:'OTP_COOLDOWN'}));
    } else if (body.action === 'SEND_CODE') {
      res.end(JSON.stringify({challengeToken:onboardingChallenge,retryAfterSeconds:30}));
    } else if (body.challengeToken === onboardingChallenge && body.code === '731942') {
      res.end(JSON.stringify({phoneProof:onboardingPhoneProof,expiresAt:'2030-01-01T00:00:00.000Z'}));
    } else {
      res.statusCode = 401;
      res.end(JSON.stringify({code:'OTP_INVALID'}));
    }
  } else if (req.url === '/partner/onboarding-requests') {
    if (published?.values?.registrationEnabled === false) {
      res.statusCode = 409;
      res.end(JSON.stringify({code:'REGISTRATION_PAUSED'}));
    } else if (verifyOnboardingPhone && JSON.parse(payload).phoneProof !== onboardingPhoneProof) {
      res.statusCode = 409;
      res.end(JSON.stringify({code:'ONBOARDING_PHONE_PROOF_REQUIRED'}));
    } else res.end(JSON.stringify({id:onboardingId,reference:onboardingReference,status:'RECEIVED'}));
  } else res.end(JSON.stringify({ status: 'APPROVED' }));
});

before(async () => {
  testDirectory = await mkdtemp(join(tmpdir(), 'qavoo-website-'));
  databasePath = join(testDirectory, 'inbox.sqlite');

  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));

  const next = fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url));
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [next, 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', QAVOO_WEBSITE_DB: databasePath,
      QAVOO_API_URL: 'http://127.0.0.1:' + api.address().port,
    },
  });
  let diagnostics = '';
  for (const stream of [server.stdout, server.stderr]) {
    stream.on('data', (chunk) => { diagnostics += chunk; });
  }
  for (let attempt = 0; attempt < 60 && server.exitCode === null; attempt++) {
    const ready = await fetch(origin).catch(() => null);
    if (ready?.ok) return;
    await delay(100);
  }
  throw new Error(`Next.js did not start. Run npm run build first.\n${diagnostics}`);
});

after(async () => {
  if (server?.exitCode === null) {
    server.kill();
    await once(server, 'exit');
  }
  api.close();
  if (testDirectory) await rm(testDirectory, { recursive: true, force: true });
});

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'" };
const decode = (value) => value.replace(/&(amp|lt|gt|quot|#x27);/g, (_, entity) => entities[entity]);

async function nativeForm(path, values) {
  const page = await fetch(origin + path);
  const html = await page.text();
  const [, form] = html.match(/<form\b[^>]*>(.*?)<\/form>/s);
  const body = new FormData();
  for (const [input] of form.matchAll(/<input\b[^>]*>/g)) {
    if (!input.includes('type="hidden"')) continue;
    const name = input.match(/ name="([^"]*)"/)?.[1];
    const value = input.match(/ value="([^"]*)"/)?.[1] ?? '';
    if (name) body.append(decode(name), decode(value));
  }
  assert.ok(body.get('submissionId'));
  assert.ok([...body.keys()].some((key) => key.startsWith('$ACTION_')));
  for (const [name, value] of Object.entries(values)) body.set(name, value);
  return body;
}

function submit(path, body, requestOrigin = origin) {
  return fetch(origin + path, {
    method: 'POST',
    redirect: 'manual',
    headers: { Origin: requestOrigin },
    body,
  });
}

test('renders all public pages with footer navigation and a header wordmark that links home', async () => {
  const pages = [
    ['/', /Home-cooked food\./], ['/about', /Our mission/],
    ['/faq', /Frequently asked questions/], ['/contact', /id="office"/],
    ['/partner', /Sign up your kitchen/], ['/partner/kitchen-terms', /Kitchen terms and food safety/],
    ['/partner/track', /Check your status in the app/], ['/terms', /Terms and conditions/],
    ['/partner/payment-terms', /Kitchen pricing and payments/],
    ['/privacy', /Our privacy notice/],
    ['/privacy/customer', /Qavoo Customer Privacy Policy/],
    ['/privacy/partner', /Qavoo Partner Privacy Policy/],
  ];
  for (const [path, content] of pages) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, content);
    const [, header] = html.match(/<header\b[^>]*>(.*?)<\/header>/s);
    assert.match(header, /alt="Qavoo"/);
    assert.match(header, /<a\b[^>]*href="\/"[^>]*>/);
    assert.equal([...header.matchAll(/<a\b/g)].length, 1);
    assert.doesNotMatch(header, /<nav\b/);
    const [, footer] = html.match(/<footer\b[^>]*>(.*?)<\/footer>/s);
    for (const [destination] of pages) assert.ok(footer.includes(`href="${destination}"`));
    assert.match(footer, /href="\/contact#office"/);
    assert.match(footer, /href="\/contact\?topic=delete-account"[^>]*>Request account deletion/);
  }
  const image = await fetch(origin + '/assets/hyderabad-biryani-hero.jpg', { method: 'HEAD' });
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  assert.equal((await fetch(origin + '/missing')).status, 404);
  assert.equal((await fetch(origin + '/.data/submissions.sqlite')).status, 404);
});

test('only Launch and current customer fees are public, including on preview-like URLs', async () => {
  for (const page of ['/partner?demo=1','/partner/payment-terms','/faq','/terms']) {
    const start = requests.length;
    const html = await (await fetch(origin + page)).text();
    assert.match(html,/₹5.5 platform fee/);
    if (page !== '/terms') {
      assert.match(html,/pricing-test-v2/);
      assert.match(html,/5%/);
    }
    assert.doesNotMatch(html,/Private service offer|Restricted staff copy|Assisted Setup|Restaurant Setup/);
    for (const path of ['/commercial/plans','/published']) {
      assert.deepEqual(requests.slice(start).find(request => request.path === path),{path,body:'',auth:undefined});
    }
  }
  apiError = 'PRICING_CHANGED';
  try {
    const fallback = await (await fetch(origin + '/partner')).text();
    assert.match(fallback,/Current rates are temporarily unavailable/);
    assert.match(fallback,/Sign up your kitchen/);
    assert.doesNotMatch(fallback,/Sensitive backend detail/);
  } finally { apiError = null; }
});

test('only effective website copy is visible and a signup pause preserves status help and deletion', async () => {
  const form = await nativeForm('/partner', {
    name:'Test chef', email:'chef@example.invalid', phone:'9876543210', kitchen:'Pause Kitchen', locality:'Hyderabad',
    ruleHygiene:'yes',ruleChecks:'yes',ruleResponsibility:'yes',
    cuisine:'Test dishes', address:'24 Test Street', businessType:'HOME_KITCHEN', taxStatus:'NOT_REGISTERED',
    consent:'yes', mapLink:'https://maps.app.goo.gl/example', fssai:'01234567890123',
  });
  published = {
    values:{
      serviceCities:'Hyderabad\nWarangal', contactEmail:'contact@qavoo.example', officeAddress:'12 Test Office Road',
      publicPlanTitle:'Launch in your neighbourhood', publicPlanDescription:'Published description of Launch.',
      maintenanceEnabled:true, maintenanceMessage:'Scheduled service work this evening.',
      registrationEnabled:false, registrationMessage:'New applicants can return on Friday.',
      bannerTitle:'Local opening', bannerMessage:'Pick-up is now available.',
      bannerLink:'https://qavoo.example/faq', bannerLinkLabel:'See the details',
      faqContent:'Which areas are open?\nHyderabad and Warangal.',
      generalTerms:'New terms heading\nPublished general terms text.',
      paymentTerms:'Current payment heading\nPublished settlement text.',
      privacyWebsite:'Published website privacy text.', privacyCustomer:'Published customer privacy text.',
      privacyPartner:'Published partner privacy text.', deletionMessage:'Use your registered email when contacting support.',
      customerAndroidUrl:'https://play.google.com/store/apps/details?id=com.qavoo',
      customerIosUrl:'https://lookalike.example/app', partnerIosUrl:'https://apps.apple.com/in/app/qavoo-partner/id123456',
      internalMarker:'Unpublished private draft',
    },
    drafts:[{ value:'Unpublished private draft' }],
  };
  try {
    for (const [path, markers] of [
      ['/', [/Warangal/, /Local opening/, /Scheduled service work this evening/, /https:\/\/play\.google\.com\/store\/apps/, /See the details/]],
      ['/faq', [/Which areas are open\?/, /Hyderabad and Warangal/]],
      ['/terms', [/Published general terms text/]],
      ['/partner/payment-terms', [/Published settlement text/]],
      ['/privacy', [/Published website privacy text/]],
      ['/privacy/customer', [/Published customer privacy text/]],
      ['/privacy/partner', [/Published partner privacy text/]],
      ['/contact', [/mailto:contact@qavoo\.example/, /12 Test Office Road/]],
      ['/contact?topic=delete-account', [/Use your registered email/, /<form\b/, /Request account deletion/]],
      ['/partner', [/Launch in your neighbourhood/, /Published description of Launch/, /Check your status in the app/, /New applications paused/, /https:\/\/apps\.apple\.com\/in\/app\/qavoo-partner/]],
    ]) {
      const html = await (await fetch(origin + path)).text();
      markers.forEach(marker => assert.match(html, marker, path));
      assert.doesNotMatch(html, /Unpublished private draft|lookalike\.example/);
      if (path === '/partner') assert.doesNotMatch(html, /<form\b|Sign up your kitchen/);
    }
    published.values.maintenanceEnabled = false;
    const start = requests.length;
    const oldPage = await (await submit('/partner', form)).text();
    assert.match(oldPage, /New applicants can return on Friday/);
    assert.equal(requests.slice(start).filter(request => request.path === '/partner/onboarding-requests').length,1);
    assert.ok(!requests.slice(start).some(request => request.path === '/partner/applications'));
  } finally { published = null; }
});

test('ordering pages explain payment first and agree on cancellations and refunds', async () => {
  for (const path of ['/', '/about', '/terms', '/faq']) {
    const page = await (await fetch(origin + path)).text();
    assert.match(page, /pay by UPI|paying by UPI/i);
    assert.doesNotMatch(page, /pay after acceptance|pay only after the kitchen accepts/i);
  }
  for (const path of ['/terms', '/faq']) {
    const page = await (await fetch(origin + path)).text();
    assert.match(page, /after payment succeeds, the kitchen either confirms automatically or reviews and accepts the order/i);
    assert.match(page, /3 minutes from receiving the paid order. After that, the order expires and Qavoo automatically requests a full refund/);
    assert.match(page, /first 30 seconds after payment succeeds/);
    assert.match(page, /at any time before the kitchen accepts/);
    assert.match(page, /start preparing after it accepts and those seconds have passed/);
    assert.match(page, /automatically requests a full refund/);
    assert.match(page, /within 72 hours/);
    assert.match(page, /bank.*longer/i);
    assert.match(page, /collect (?:it|your order) from the kitchen/i);
  }
  const partner = await (await fetch(origin + '/partner/payment-terms')).text();
  assert.match(partner, /receive orders after payment succeeds/);
  assert.match(partner, /3 minutes from receiving the paid order before it expires/);
  assert.match(partner, /30-second cancellation window closes/);
  assert.match(partner, /reason.*automatically requests a full refund/i);
});

test('explains rounding and the kitchen share consistently', async () => {
  for (const path of ['/terms', '/faq', '/partner/payment-terms']) {
    const page = await (await fetch(origin + path)).text();
    assert.match(page, /nearest rupee/);
    assert.match(page, /50 paise or more/);
    assert.match(page, /Qavoo receives/);
    assert.doesNotMatch(page, /round-off discount/);
  }
  const terms = await (await fetch(origin + '/partner/payment-terms')).text();
  assert.match(terms, /earnings decrease by ₹0.45/);
  assert.match(terms, /Qavoo receives ₹0.20 on top of the platform fee/);
});

test('explains monthly settlements in partner terms and the FAQ', async () => {
  const terms = await (await fetch(origin + '/partner/payment-terms')).text();
  const faq = await (await fetch(origin + '/faq')).text();
  assert.match(terms, /first calendar day of each month/);
  assert.match(terms, /href="\/faq#partner-settlements"/);
  assert.match(faq, /id="partner-settlements"/);
  assert.match(faq, /first calendar day of each month/);
  assert.match(faq, /href="\/partner\/payment-terms"/);
  const [, legal] = faq.match(/<section id="legal-and-help">(.*?)<\/section>/s);
  assert.match(legal, /href="\/privacy\/customer"/);
  assert.match(legal, /href="\/privacy\/partner"/);
  assert.match(legal, /href="\/contact\?topic=delete-account"/);
});

test('default FAQ and terms use effective order and settlement timings when no edited copy is published', async () => {
  published = {values:{decisionMinutes:12,cancelSeconds:45,refundHours:48,settlementDay:7}};
  try {
    for (const path of ['/terms','/faq']) {
      const html = await (await fetch(origin + path)).text();
      assert.match(html,/12 minutes from receiving the paid order/);
      assert.match(html,/first 45 seconds after payment succeeds/);
      assert.match(html,/48 hours of provider acknowledgement/);
      assert.doesNotMatch(html,/\b3 minutes from receiving the paid order|first 30 seconds after payment succeeds|72 hours of initiation/);
      if (path === '/faq') assert.match(html,/day 7 of each month/);
    }
    const partnerTerms = await (await fetch(origin + '/partner/payment-terms')).text();
    assert.match(partnerTerms,/day 7 of each month/);
    assert.match(partnerTerms,/12 minutes from receiving the paid order/);
    assert.match(partnerTerms,/45-second cancellation window closes/);
    assert.doesNotMatch(partnerTerms,/first calendar day of each month|30-second cancellation window/);
  } finally { published = null; }
});

test('publishes separate app privacy policies with privacy and deletion contact options', async () => {
  for (const [app, title, disclosure] of [
    ['customer', 'Qavoo Customer Privacy Policy', 'to find nearby kitchens'],
    ['partner', 'Qavoo Partner Privacy Policy', 'Customer information in order requests'],
  ]) {
    const response = await fetch(origin + '/privacy/' + app);
    assert.equal(response.status, 200);
    const html = await response.text();
    const [, content] = html.match(/<article\b[^>]*>(.*?)<\/article>/s);
    assert.ok(content.includes('<h1>' + title + '</h1>'));
    assert.ok(content.includes(disclosure));
    assert.ok(content.includes('Choose Privacy request') || content.includes('choose Privacy request'));
    assert.match(content, /href="\/contact"[^>]*>Contact us/);
    assert.match(content, /href="\/contact\?topic=delete-account"[^>]*>Request account deletion/);
  }
});

test('shows download links only for configured app stores', async () => {
  const homepage = await fetch(origin);
  const html = await homepage.text();
  const [, badges] = html.match(/<ul class="app-store-links"[^>]*>(.*?)<\/ul>/s);
  const entries = [...badges.matchAll(/<li>(.*?)<\/li>/gs)].map(([, entry]) => entry);
  assert.equal(entries.length, 2);
  for (const [index, [name, url]] of [
    ['Google Play', process.env.QAVOO_GOOGLE_PLAY_URL],
    ['App Store', process.env.QAVOO_APP_STORE_URL],
  ].entries()) {
    assert.ok(entries[index].includes(name));
    if (url) {
      assert.equal(decode(entries[index].match(/href="([^"]*)"/)[1]), url);
      assert.match(entries[index], /Download on/);
    } else {
      assert.match(entries[index], /Coming soon on/);
      assert.doesNotMatch(entries[index], /<a\b/);
    }
  }
});

test('shows clearly labelled price comparisons with matching savings', async () => {
  const homepage = await fetch(origin);
  const html = await homepage.text();
  assert.match(html, /Hypothetical prices for comparable portions before fees and taxes/);
  const cards = [...html.matchAll(/<button(?=[^>]*class="price-example")(?=[^>]*aria-expanded="false")[^>]*>(.*?)<\/button>/gs)];
  assert.equal(cards.length, 3);
  for (const [index, [elsewhere, qavoo, savings]] of [[100, 90, 10], [280, 210, 25], [250, 175, 30]].entries()) {
    const [, card] = cards[index];
    assert.ok(card.includes(`Other app example <strong>₹${elsewhere}</strong>`));
    assert.match(card, /Qavoo example/);
    assert.ok(card.includes(`Qavoo menu price example <strong>₹${qavoo}</strong>`));
    assert.ok(card.includes(`${savings}% less in this example`));
  }
});

test('keeps general Contact focused on support and accepts direct account deletion requests', async () => {
  const contact = await fetch(origin + '/contact');
  const contactHtml = await contact.text();
  const [, main] = contactHtml.match(/<main\b[^>]*>(.*?)<\/main>/s);
  const [, footer] = contactHtml.match(/<footer\b[^>]*>(.*?)<\/footer>/s);
  assert.match(main, /href="mailto:qavooapp@gmail\.com">qavooapp@gmail\.com<\/a>/);
  assert.match(main, /<h2>Send a message<\/h2>/);
  assert.doesNotMatch(main, /href="\/contact\?topic=delete-account"/);
  assert.match(footer, /href="\/contact\?topic=delete-account"[^>]*>Request account deletion/);
  const moveForm = await fetch(origin + '/contact?topic=kitchen-location');
  assert.match(await moveForm.text(), /<option selected="">Kitchen or partnership<\/option>/);
  const privacyForm = await fetch(origin + '/contact?topic=privacy-request');
  assert.match(await privacyForm.text(), /<option selected="">Privacy request<\/option>/);

  const path = '/contact?topic=delete-account';
  const body = await nativeForm(path, {
    name: 'Test customer', email: 'qa@example.invalid', phone: '12345', app: 'Unknown app',
  });
  const invalid = await submit(path, body);
  const invalidHtml = await invalid.text();
  assert.match(invalidHtml, /10-digit mobile number/);
  assert.match(invalidHtml, /Choose the Qavoo app/);
  assert.match(invalidHtml, /Confirm that you want to request deletion/);

  body.set('phone', '9876543210');
  body.set('app', 'Qavoo Partner');
  body.set('consent', 'yes');
  const response = await submit(path, body);
  assert.equal(response.status, 303);
  const receipt = await fetch(new URL(response.headers.get('location'), origin));
  const receiptHtml = await receipt.text();
  assert.match(receiptHtml, /Account deletion request received/);
  assert.ok(receiptHtml.includes(contactId));
  assert.deepEqual(requests.findLast(request => request.path === '/support/contact'), { path:'/support/contact', auth:undefined, body:{
    requestId:body.get('submissionId'), topic:'DELETE_ACCOUNT', app:'partner', phone:'+919876543210',
    name:'Test customer', email:'qa@example.invalid', message:'Request to delete my account and associated personal data.',
  }});
  assert.doesNotMatch(receiptHtml, /9876543210|qa@example\.invalid/);
  const retry = await submit(path, body);
  assert.equal(retry.headers.get('location'), response.headers.get('location'));

  const store = openSubmissions(databasePath);
  try {
    const records = store.list().filter((entry) => entry.id === body.get('submissionId'));
    assert.equal(records.length, 1);
    assert.equal(records[0].fields.topic, 'Delete account request');
    assert.equal(records[0].fields.app, 'Qavoo Partner');
    assert.equal(records[0].fields.phone, '9876543210');
  } finally {
    store.close();
  }
});

test('rejects invalid details and unsafe origins without persisting forms', async () => {
  const body = await nativeForm('/partner', {
    name: '<Test name>', email: 'wrong', phone: '12345',
    locality: 'Hyderabad', cuisine: 'Test dishes',
  });
  const invalid = await submit('/partner', body);
  const html = await invalid.text();
  assert.match(html, /10-digit mobile number/);
  assert.match(html, /valid email/);
  assert.match(html, /Confirm that/);
  assert.match(html, /&lt;Test name&gt;/);
  const crossOrigin = await submit('/partner', body, 'https://other.invalid');
  assert.ok(crossOrigin.status >= 400);
  const store = openSubmissions(databasePath);
  try {
    assert.equal(store.has('/partner', body.get('submissionId')), false);
  } finally {
    store.close();
  }
});

test('persists contact requests and keeps retries idempotent', async () => {
  const forms = [
    ['/contact', 'Message received', { topic: 'Order or payment', message: 'Synthetic testing message' }],
  ];
  for (const [path, receiptHeading, details] of forms) {
    const body = await nativeForm(path, {
      name: 'Test visitor', email: 'qa@example.invalid', consent: 'yes', ...details,
    });
    const response = await submit(path, body);
    assert.equal(response.status, 303);
    const receiptUrl = response.headers.get('location');
    const receipt = await fetch(new URL(receiptUrl, origin));
    const receiptText = await receipt.text();
    assert.match(receiptText, new RegExp(receiptHeading));
    assert.ok(!receiptText.includes(body.get('email')));
    body.set('name', 'Changed retry');
    const retry = await submit(path, body);
    assert.equal(retry.headers.get('location'), receiptUrl);
    const store = openSubmissions(databasePath);
    try {
      const records = store.list().filter((entry) => entry.id === body.get('submissionId'));
      assert.equal(records.length, 1);
      assert.equal(records[0].fields.name, 'Test visitor');
    } finally {
      store.close();
    }
  }
});

test('excludes the local enquiry database from production traces', async () => {
  for (const route of ['contact', 'partner']) {
    const url = new URL(`../.next/server/app/${route}/page.js.nft.json`, import.meta.url);
    const trace = JSON.parse(await readFile(url, 'utf8'));
    assert.ok(trace.files.every((path) => !path.includes('/.data/')));
  }
});

test('short website enquiry shows published pricing and sends only request details', async () => {
  const page = await fetch(origin + '/partner');
  const html = await page.text();
  assert.match(html,/Sign up your kitchen/);
  assert.match(html,/Do you need help/);
  assert.match(html,/You earn<\/dt><dd>₹190/);
  assert.match(html,/Order commission/);
  assert.match(html,/5%/);
  assert.equal(page.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
  assert.doesNotMatch(html,/maps\.googleapis\.com|Application step|Pickup location|Full kitchen address|Payout method|type="file"/);

  const fields = {
    name:'Test owner',phone:'9876543210',kitchen:'Fixture Kitchen',locality:'Hyderabad',
    ruleHygiene:'yes',ruleChecks:'yes',ruleResponsibility:'yes',
    consent:'yes',helpTopic:'FSSAI',helpNote:'Help with registration',
  };
  const form = await nativeForm('/partner',fields);
  const start = requests.length;
  for (const [field,invalid,expected] of [
    ['kitchen','',/Kitchen name is required/],
    ['locality',' ',/Area and city is required/],
    ['helpTopic','UNKNOWN',/Choose an available onboarding help topic/],
    ['consent','',/Confirm that we can use these details to respond/],
    ['ruleChecks','',/Read and accept all three kitchen rules/],
  ]) {
    form.set(field,invalid);
    assert.match(await (await submit('/partner',form)).text(),expected);
    form.set(field,fields[field]);
  }
  assert.equal(requests.slice(start).filter(request => request.path === '/partner/onboarding-requests').length,0);
  apiError = 'INTERNAL';
  const unavailable = await (await submit('/partner',form)).text();
  apiError = null;
  assert.match(unavailable,/partner service is unavailable/);
  assert.doesNotMatch(unavailable,/Request received|Sensitive backend detail/);
  const receipt = await (await submit('/partner',form)).text();
  assert.match(receipt,/Request received/);
  assert.match(receipt,/Keep this reference to check your status/);
  assert.ok(receipt.includes(onboardingReference));
  assert.ok(!receipt.includes(onboardingId));
  assert.doesNotMatch(receipt,/Pending verification|9876543210|Help with registration/);
  const sent = requests.slice(start).filter(req => req.path === '/partner/onboarding-requests');
  assert.deepEqual(sent.at(-2),sent.at(-1));
  assert.deepEqual(sent.at(-1),{
    path:'/partner/onboarding-requests',auth:undefined,
    body:{requestId:form.get('submissionId'),source:'web',consent:true,kitchenTermsVersion:'kitchen-terms-v1',kitchenRules:acceptedKitchenRules,name:fields.name,phone:'+91'+fields.phone,
      kitchen:fields.kitchen,locality:fields.locality,help:{topic:'FSSAI',note:fields.helpNote}},
  });
  assert.ok(!requests.slice(start).some(req=>['/partner/applications','/partner/location/verify'].includes(req.path)));
  const store = openSubmissions(databasePath);
  try { assert.equal(store.has('/partner',form.get('submissionId')),false); } finally { store.close(); }
});

test('website signup verifies through a same-origin route and forwards proof only on final send', async () => {
  verifyOnboardingPhone = true;
  try {
    const page = await (await fetch(origin + '/partner')).text();
    assert.match(page, /You’ll get an OTP on this number/);
    assert.doesNotMatch(page, /Send verification code|Verify code/);
    assert.doesNotMatch(page, /<button[^>]*type="submit"[^>]*disabled/);
    const form = await nativeForm('/partner', {
      name:'Test owner',phone:'9876543210',kitchen:'Fixture Kitchen',locality:'Hyderabad',consent:'yes',
      ruleHygiene:'yes',ruleChecks:'yes',ruleResponsibility:'yes',
    });
    const requestId = form.get('submissionId');
    const phone = '+919876543210';
    const start = requests.length;
    const send = {action:'SEND_CODE',requestId,phone};
    const post = (body, site = origin) => fetch(origin + '/partner/verify-phone', {
      method:'POST', headers:{Origin:site,'Content-Type':'application/json'}, body:JSON.stringify(body),
    });
    assert.equal((await post(send,'https://different.example')).status,403);
    assert.equal(requests.length,start);
    const challenge = await post({...send, source:'app', kind:'APPLICATION'});
    assert.equal(challenge.headers.get('cache-control'),'private, no-store');
    assert.deepEqual(await challenge.json(),{challengeToken:onboardingChallenge,retryAfterSeconds:30});
    assert.deepEqual(requests.at(-1),{path:'/partner/onboarding-verification',auth:undefined,body:{...send,source:'web'}});
    const limited = await post({...send,phone:'+919876543214'});
    assert.equal(limited.status,429);
    assert.equal(limited.headers.get('retry-after'),'17');
    const verify = {...send,action:'VERIFY_CODE',challengeToken:onboardingChallenge};
    const wrong = await post({...verify,code:'000000'});
    assert.equal(wrong.status,401);
    assert.match((await wrong.json()).error,/didn’t match/);
    const valid = await (await post({...verify,code:'731942'})).json();
    assert.equal(valid.phoneProof,onboardingPhoneProof);
    assert.ok(!requests.slice(start).some(request=>request.path === '/partner/onboarding-requests'));
    const missing = await (await submit('/partner',form)).text();
    assert.match(missing,/Press Sign up to get an OTP/);
    assert.doesNotMatch(missing,/Request received/);
    form.set('phoneProof',valid.phoneProof);
    const receipt = await (await submit('/partner',form)).text();
    assert.match(receipt,/Request received/);
    assert.ok(!receipt.includes(onboardingPhoneProof));
    const forwarded = requests.findLast(request => request.path === '/partner/onboarding-requests');
    assert.equal(forwarded.body.requestId,requestId);
    assert.equal(forwarded.body.phoneProof,onboardingPhoneProof);
    assert.equal(forwarded.body.code,undefined);
  } finally {
    verifyOnboardingPhone = false;
  }
});

test('application status points to the partner app and the old tracking API is gone', async () => {
  const html = await (await fetch(origin + '/partner/track')).text();
  assert.match(html, /Check your status in the app/);
  assert.match(html, /aria-label="Qavoo Partner downloads"/);
  assert.match(html, /Coming soon on/);
  assert.doesNotMatch(html, /<form\b|<input\b/);
  const start = requests.length;
  for (const body of [{ action:'STATUS', id:'12345678' }, { action:'SEND_CODE', id:applicationId, phone:'+919876543210' }]) {
    const response = await fetch(origin + '/partner/track/api', {
      method:'POST', headers:{ Origin:origin, 'Content-Type':'application/json' }, body:JSON.stringify(body),
    });
    assert.equal(response.status, 404);
  }
  assert.ok(requests.slice(start).every(({ path }) => !path.startsWith('/partner/')));
});

test('the kitchen terms keep their wording within one version', () => {
  const wording = createHash('sha256').update(JSON.stringify([acceptedKitchenRules, kitchenTerms])).digest('hex');
  assert.deepEqual([kitchenTermsVersion, wording], ['kitchen-terms-v1', 'ebd6520ad49ccbc748eb944bcacf3161942948a5a591fa7c90e3ef423cfdad86'],
    'Kitchens accepted this wording. If you change it, raise kitchenTermsVersion here and in the backend, then update this test.');
});

test('kitchen terms cover hygiene, surprise checks and responsibility', async () => {
  const html = await (await fetch(origin + '/partner/kitchen-terms')).text();
  for (const text of [/FSSAI/, /Surprise hygiene checks/, /without telling you first/, /food poisoning, an injury or a death/,
    /don’t take away a customer’s legal rights/, /Draft for legal review before launch/, /kitchen-terms-v1/]) assert.match(html, text);
  const signup = await (await fetch(origin + '/partner')).text();
  assert.match(signup, /href="\/partner\/kitchen-terms"/);
  for (const name of ['ruleHygiene', 'ruleChecks', 'ruleResponsibility', 'consent']) {
    assert.match(signup, new RegExp(`<input(?=[^>]*name="${name}")(?=[^>]*required)`));
  }
  for (const { text } of acceptedKitchenRules) assert.ok(signup.includes(text), text);
  assert.match(await (await fetch(origin + '/terms')).text(), /Food safety and responsibility/);
  assert.match(signup, /<s>₹2,499<\/s>.*Free now/);
  const home = await (await fetch(origin + '/')).text();
  assert.match(home, /Join Qavoo as a kitchen partner/);
  assert.match(home, /Joining is free right now instead of ₹2,499/);
  for (const page of [signup, home]) assert.match(page, /<strong>5%<\/strong>.*?Instead of up to 30% commission in other apps/s);
  assert.match(home, /aria-label="Qavoo Partner downloads"/);
});

test('public website has no Admin workspace or staff proxy', async () => {
  const start = requests.length;
  for (const path of ['/admin', '/admin/api', '/operations/kitchens/example', '/profile']) {
    assert.equal((await fetch(origin + path,{redirect:'manual'})).status,404);
  }
  const response = await fetch(origin + '/admin/api', {
    method:'POST', headers:{Origin:origin, 'Content-Type':'application/json'},
    body:JSON.stringify({action:'LOGIN',email:'local@example.test',password:'Example staff password'}),
  });
  assert.equal(response.status,404);
  assert.ok(requests.slice(start).every(({path}) => !path.startsWith('/admin/')));
});

test('failed contact delivery preserves the original message in the public submission queue', async () => {
  const path = '/contact';
  const fields = { name:'Local test', email:'test@example.invalid', app:'Qavoo', phone:'9876543210', topic:'Delayed refund', message:'Please check my refund.', consent:'yes' };
  const form = await nativeForm(path, fields);
  form.set('customerId','forged');
  apiError = 'SUPPORT_CONFLICT';
  const queued = await submit(path,form);
  apiError = null;
  assert.equal(queued.status,303);
  const receipt = new URL(queued.headers.get('location'),origin);
  const html = await (await fetch(receipt)).text();
  assert.match(html,/saved locally/);
  assert.doesNotMatch(html,/Sensitive backend detail|9876543210|test@example/);
  const store = openSubmissions(databasePath);
  try {
    const saved = store.pendingContacts(form.get('submissionId'));
    assert.equal(saved.length,1);
    assert.equal(saved[0].fields.message,fields.message);
    assert.equal(saved[0].fields.customerId,undefined);
  } finally { store.close(); }
});
