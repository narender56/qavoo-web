import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createServer as createBackend } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { openSubmissions } from '../lib/submissions.mjs';

let server;
let origin;
let testDirectory;
let databasePath;
const password = randomBytes(22).toString('hex');
const token = randomBytes(32).toString('hex');
const staffToken = randomBytes(32).toString('hex');
let active = false;
const applicationId = randomUUID();
const caseToken = randomBytes(32).toString('hex');
const riderToken = randomBytes(32).toString('hex');
const requests = [];
const contactId = randomUUID();
let staffScope = 'GLOBAL';
let apiError;
let overload;
let published;
let verifyApplications = false;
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
  } else if (req.url === '/commercial/plans') {
    res.end(JSON.stringify({ termsVersion:'pricing-test-v2', terms:'Restricted staff copy', effectiveAt:'2026-03-01T00:00:00Z',
      gstBasisPoints:500, platformFeePaise:550, offers:[
        { id:'LAUNCH', setupPaise:0,monthlyPaise:0,totalPaise:0,taxPaise:0 },
        { id:'ASSISTED',name:'Private service offer',totalPaise:49900 },
      ] }));
  } else if (req.url === '/support/contact') {
    res.end(JSON.stringify({ id:contactId, status:'RECEIVED' }));
  } else if (req.url === '/partner/applications') {
    res.end(JSON.stringify({ id: applicationId, status: 'PENDING' }));
  } else if (req.url === '/rider/auth') {
    res.end(JSON.stringify({token:riderToken,rider:{id:'rider-test'}}));
  } else if (req.url.split('?')[0] === '/rider/jobs') {
    if (req.headers.authorization !== 'Bearer ' + riderToken) res.statusCode = 401;
    const paged = new URL(req.url,'http://127.0.0.1').searchParams.has('before');
    res.end(JSON.stringify(req.method === 'GET' ? {rider:{id:'rider-test'},jobs:[],payouts:[],token:riderToken,
      ...(paged && {activeJob:null,history:[{id:'closed-job',status:'CLOSED'}],nextCursor:null})} : {saved:true}));
  } else if (req.url === '/rider/applications') {
    res.end(JSON.stringify(req.method === 'GET' ? {zones:[{id:'test-hyd',name:'Hyderabad',internalKey:'private'}]} :
      {id:applicationId,status:'PENDING',internalKey:'private'}));
  } else if (req.url === '/partner/applicant') {
    const { action, code } = JSON.parse(payload);
    if (action === 'SEND_CODE') res.end(JSON.stringify({ challengeToken: 'challenge' }));
    else if (action === 'VERIFY_CODE' ? code !== '123456' : req.headers.authorization !== 'Bearer ' + caseToken) {
      res.statusCode = 401;
      res.end(JSON.stringify({ code: 'APPLICANT_AUTH_INVALID' }));
    } else res.end(JSON.stringify({ token: caseToken, case: {
      id: applicationId, version: 1, stage: 'INFORMATION_REQUIRED', fields: { kitchen: 'Test Kitchen', phone: 'secret' },
      evidence: 'internal only', history: [{ stage: 'UNDER_REVIEW', at: '2026-01-01', reviewerId: 'private' }],
    }}));
  } else if (req.url === '/admin/auth/login') {
    if (JSON.parse(payload).password !== password) {
      res.statusCode = 401;
      res.end('{}');
    } else res.end(JSON.stringify({ challengeToken: 'challenge' }));
  } else if (req.url === '/admin/auth/mfa') {
    active = JSON.parse(payload).challengeToken === 'challenge' && JSON.parse(payload).code === '123456';
    res.statusCode = active ? 200 : 401;
    res.end(JSON.stringify(active ? { token: staffToken } : {}));
  } else if (req.url === '/admin/auth/activate/start') {
    res.end(JSON.stringify({ confirmationToken: 'confirm', secret: 'example' }));
  } else if (req.url.startsWith('/admin/') && (!active || req.headers.authorization !== 'Bearer ' + staffToken)) {
    res.statusCode = 401;
    res.end('{}');
  } else if (req.url === '/admin/auth/logout') {
    active = false;
    res.end('{}');
  } else if (req.url === '/admin/support' && req.method === 'GET') {
    res.end(JSON.stringify({ cases:[], permissions:{canManage:true} }));
  } else if (req.url === '/admin/session') {
    res.end(JSON.stringify({ grants:[{ scope:{ type:staffScope }, permissions:['support.manage','support.read'] }] }));
  } else if (req.url === '/admin/partners') {
    res.end(JSON.stringify({ applications: [{ id: applicationId, ...(verifyApplications && {canVerify:true}) }], kitchens: [], requests: [] }));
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
      QAVOO_ADMIN_TOKEN: token, QAVOO_ADMIN_PASSWORD: password,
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
    ['/partner', /Kitchen partner application/], ['/terms', /Terms and conditions/],
    ['/partner/payment-terms', /Partner payment and settlement terms/],
    ['/privacy', /Website privacy notice/],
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
      assert.match(html,/₹0/);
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
    assert.match(fallback,/Join Qavoo for free/);
    assert.doesNotMatch(fallback,/Sensitive backend detail/);
  } finally { apiError = null; }
});

test('only effective website copy is visible and a signup pause preserves tracking and deletion', async () => {
  const form = await nativeForm('/partner', {
    name:'Test chef', email:'chef@example.invalid', phone:'9876543210', kitchen:'Pause Kitchen', locality:'Hyderabad',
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
      ['/partner', [/Launch in your neighbourhood/, /Published description of Launch/, /Track an existing application/, /New applications paused/, /https:\/\/apps\.apple\.com\/in\/app\/qavoo-partner/]],
    ]) {
      const html = await (await fetch(origin + path)).text();
      markers.forEach(marker => assert.match(html, marker, path));
      assert.doesNotMatch(html, /Unpublished private draft|lookalike\.example/);
      if (path === '/partner') assert.doesNotMatch(html, /<form\b|Kitchen partner application/);
    }
    published.values.maintenanceEnabled = false;
    const start = requests.length;
    const oldPage = await (await submit('/partner', form)).text();
    assert.match(oldPage, /New applicants can return on Friday/);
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
    assert.match(page, /10 minutes from receiving the paid order. After that, the order expires and Qavoo automatically requests a full refund/);
    assert.match(page, /first 30 seconds after payment succeeds/);
    assert.match(page, /start preparing after that window closes/);
    assert.match(page, /automatically requests a full refund/);
    assert.match(page, /within 72 hours/);
    assert.match(page, /bank.*longer/i);
    assert.match(page, /the kitchen handles delivery/i);
  }
  const partner = await (await fetch(origin + '/partner/payment-terms')).text();
  assert.match(partner, /receive orders after payment succeeds/);
  assert.match(partner, /10 minutes from receiving the paid order before it expires/);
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
      assert.doesNotMatch(html,/10 minutes from receiving the paid order|first 30 seconds after payment succeeds|72 hours of initiation/);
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
    ['customer', 'Qavoo Customer Privacy Policy', 'Location and saved addresses'],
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
  const cards = [...html.matchAll(/<details class="price-example">(.*?)<\/details>/gs)];
  assert.equal(cards.length, 3);
  for (const [index, [elsewhere, qavoo, savings]] of [[100, 90, 10], [280, 210, 25], [250, 175, 30]].entries()) {
    const [, card] = cards[index];
    const [, summary, result] = card.match(/<summary[^>]*>(.*?)<\/summary>(.*)/s);
    assert.ok(summary.includes(`₹${elsewhere}`));
    assert.match(summary, /Show Qavoo example/);
    assert.ok(result.includes(`₹${qavoo}`));
    assert.ok(result.includes(`${savings}% less in this example`));
  }
});

test('accepts account deletion requests through a direct Contact Us link', async () => {
  const contact = await fetch(origin + '/contact');
  const contactHtml = await contact.text();
  assert.match(contactHtml, /href="mailto:qavooapp@gmail\.com">qavooapp@gmail\.com<\/a>/);
  const [, callout] = contactHtml.match(/<section class="contact-deletion"[^>]*>(.*?)<\/section>/s);
  assert.match(callout, /href="\/contact\?topic=delete-account"[^>]*>Request account deletion/);
  assert.match(callout, /<strong>Settings<\/strong>/);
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
  assert.match(invalidHtml, /10-digit Indian mobile/);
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
  assert.match(html, /10-digit Indian mobile/);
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

test('sends validated applications to the common intake with a status-neutral receipt', async () => {
  const fields = {
    name: 'Test chef', email: 'qa@example.invalid', phone: '9876543210', kitchen: 'Test Kitchen',
    locality: 'Hyderabad', cuisine: 'Test dishes', address: '24 Test Street',
    businessType: 'HOME_KITCHEN', taxStatus: 'NOT_REGISTERED',
    consent: 'yes', mapLink: 'https://maps.app.goo.gl/example', fssai: '01234567890123',
  };
  const form = await nativeForm('/partner', fields);
  const count = requests.length;
  for (const [field, invalid, expected] of [
    ['kitchen', '', /Kitchen name is required/],
    ['address', ' ', /Full kitchen address is required/],
    ['businessType', 'BUSINESS', /Choose a business type/],
    ['taxStatus', 'OTHER', /Choose a GST registration status/],
    ['mapLink', 'https://www.google.com.evil.example/maps', /HTTPS Google Maps/],
    ['fssai', '123', /14-digit FSSAI/],
  ]) {
    form.set(field, invalid);
    assert.match(await (await submit('/partner', form)).text(), expected);
    form.set(field, fields[field]);
  }
  assert.ok(requests.slice(count).every(request => ['/commercial/plans','/published'].includes(request.path) && !request.body));
  apiError = 'INTERNAL';
  const unavailable = await (await submit('/partner', form)).text();
  apiError = null;
  assert.match(unavailable, /partner service is unavailable/);
  assert.doesNotMatch(unavailable, /Application received|Sensitive backend detail/);
  const html = await (await submit('/partner', form)).text();
  assert.match(html, /Application received/);
  assert.match(html, /Verify your number to see the current status/);
  assert.doesNotMatch(html, /Pending review/);
  assert.ok(html.includes(applicationId));
  assert.doesNotMatch(html, /qa@example.invalid|9876543210/);
  const applications = requests.filter(req => req.path === '/partner/applications');
  assert.deepEqual(applications.at(-2), applications.at(-1));
  assert.deepEqual(applications.at(-1), {
    path: '/partner/applications', auth: undefined,
    body: { ...fields, source: 'web', consent: true, phone: '+91' + fields.phone, requestId: form.get('submissionId') },
  });
  const store = openSubmissions(databasePath);
  try {
    assert.equal(store.has('/partner', form.get('submissionId')), false);
  } finally { store.close(); }
});

function admin(body, cookie = '', source = origin) {
  return fetch(origin + '/admin/api', {
    headers: { Origin: source, Cookie: cookie, 'Content-Type': 'application/json' },
    method: body ? 'POST' : 'GET',
    body: body && JSON.stringify(body),
  });
}

test('protects review records and verifies decisions before proxying to the partner service', async () => {
  const login = { action: 'LOGIN', email: 'operator@example.test', password };
  const approval = { type: 'applications', id: applicationId, action: 'APPROVE', verified: true, latitude: 17.2, longitude: 78.9 };
  assert.equal((await admin()).status, 401);
  assert.equal((await admin(approval, 'qavoo_admin=invalid')).status, 401);
  assert.equal((await admin(login, '', 'https://unrelated.example')).status, 403);
  assert.equal((await admin({ ...login, password: 'bad' })).status, 401);
  const first = await admin(login);
  assert.equal(first.headers.get('set-cookie'), null);
  const challenge = await first.json();
  assert.deepEqual(challenge, { challengeToken: 'challenge' });
  assert.equal(requests.at(-1).auth, undefined);
  assert.equal((await admin({action: 'MFA', ...challenge, code:'999999'})).status, 401);
  const loggedIn = await admin({action: 'MFA', ...challenge, code:'123456'});
  assert.deepEqual(await loggedIn.json(), { signedIn: true });
  assert.equal(loggedIn.status, 200);
  const setCookie = loggedIn.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
  assert.match(setCookie, /Path=\/admin/i);
  assert.ok(!setCookie.includes(token) && !setCookie.includes(password));
  const cookie = setCookie.split(';')[0];
  assert.equal((await fetch(origin + '/admin/api?view=monitoring')).status,401);
  const monitoring = await fetch(origin + '/admin/api?view=monitoring',{headers:{Cookie:cookie}});
  assert.equal(monitoring.status,200);
  assert.match(monitoring.headers.get('cache-control'),/no-store/);
  assert.deepEqual(requests.at(-1),{path:'/admin/operations/monitoring',auth:'Bearer ' + staffToken,body:''});
  const intake = {action:'PAUSE',reason:'Simulated intake outage drill.',version:0,requestId:randomUUID()};
  assert.equal((await admin({type:'intake',...intake},'',origin)).status,401);
  assert.equal((await admin({type:'intake',...intake},cookie,'https://other.invalid')).status,403);
  assert.equal((await admin({type:'intake',...intake,version:-1},cookie)).status,400);
  assert.equal((await admin({type:'intake',...intake,scope:'forged',database:'ignored'},cookie)).status,200);
  assert.deepEqual(requests.at(-1),{path:'/admin/operations/intake',auth:'Bearer ' + staffToken,body:intake});
  const fleet = await fetch(origin + '/admin/api?view=fleet',{headers:{Cookie:cookie}});
  assert.equal(fleet.status,200);
  assert.deepEqual(requests.at(-1),{path:'/admin/fleet',auth:'Bearer ' + staffToken,body:''});
  const dispatchQueue = await fetch(origin + '/admin/api?view=fleet&zoneId=test-hyd&stage=COMPLETED&before=page&actorId=ignored',
    {headers:{Cookie:cookie}});
  assert.equal(dispatchQueue.status,200);
  assert.deepEqual(requests.at(-1),{path:'/admin/fleet?zoneId=test-hyd&stage=COMPLETED&before=page',auth:'Bearer ' + staffToken,body:''});
  const fleetAction = {action:'ASSIGN',id:'order-01',version:7,requestId:randomUUID(),riderId:'rider-test'};
  assert.equal((await admin({type:'fleet',...fleetAction},cookie,'https://other.invalid')).status,403);
  assert.equal((await admin({type:'fleet',...fleetAction,actorId:'attempted override'},cookie)).status,200);
  assert.deepEqual(requests.at(-1),{path:'/admin/fleet',auth:'Bearer ' + staffToken,body:fleetAction});
  assert.equal((await admin(approval, cookie, 'https://other.invalid')).status, 403);
  const count = requests.length;
  for (const invalid of [
    { verified: false }, { latitude: null }, { latitude: 90.01 }, { longitude: -181 }, { type: 'kitchens' },
    { id: '../../escape' }, { action: 'REJECT', reason: 'short' }, { type: 'kitchens', action: 'SUSPEND' },
  ]) assert.equal((await admin({ ...approval, ...invalid }, cookie)).status, 400);
  assert.equal(requests.length, count);
  const queue = await admin(null, cookie);
  assert.equal(queue.status, 200);
  assert.match(queue.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await queue.json(), { applications: [{ id: applicationId }], kitchens: [], requests: [] });
  assert.equal(requests.at(-1).auth, 'Bearer ' + staffToken);
  const view = await fetch(origin + '/admin/api?view=operations', {headers:{Cookie:cookie}});
  assert.equal(view.status, 200);
  assert.match(view.headers.get('cache-control'), /no-store/);
  assert.equal(requests.at(-1).path, '/admin/operations');
  const publishing = await fetch(origin + '/admin/api?view=publishing', {headers:{Cookie:cookie}});
  assert.equal(publishing.status, 200);
  assert.match(publishing.headers.get('cache-control'), /no-store/);
  assert.deepEqual(requests.at(-1), {path:'/admin/publishing',auth:'Bearer ' + staffToken,body:{action:'DESK'}});
  const change = {
    action:'PREVIEW', kind:'CONTENT',key:'bannerTitle',scope:'GLOBAL',value:'Qavoo notice',revision:4,
    effectiveAt:null,expiresAt:null,reason:'Preview a local announcement.',requestId:randomUUID(),
  };
  assert.equal((await admin({type:'publishing',...change})).status,401);
  assert.equal((await admin({type:'publishing',...change},cookie,'https://other.invalid')).status,403);
  assert.equal((await admin({type:'publishing',...change,scope:'KITCHEN:4'},cookie)).status,400);
  assert.equal((await admin({type:'publishing',...change,actorId:'forged',approvedBy:'forged'},cookie)).status,200);
  assert.deepEqual(requests.at(-1), {path:'/admin/publishing',auth:'Bearer ' + staffToken,body:change});
  verifyApplications = true;
  published = {values:{verificationDocuments:'Business registration, Pickup handover'}};
  try {
    const review = await admin(null,cookie);
    assert.deepEqual((await review.json()).verificationDocuments, ['Business registration','Pickup handover']);
  } finally { verifyApplications = false; published = null; }
  for (const [action, endpoint, body] of [
    ['PHONE_SEARCH', 'search', {phone:'+919876543210'}],
    ['TASK', 'task', {id:'application:' + applicationId, version:0, stage:'OPEN', ownerId:null}],
  ]) {
    const input = { action, ...body, scope:'GLOBAL', actorId:'forged' };
    assert.equal((await admin(input, '', origin)).status, 401);
    assert.equal((await admin(input, cookie, 'https://other.invalid')).status, 403);
    assert.equal((await admin(input, cookie)).status, 200);
    assert.deepEqual(requests.at(-1), { path:'/admin/operations/' + endpoint, auth:'Bearer ' + staffToken, body });
  }
  const reason = 'Please supply an accurate address.';
  for (const [type, action] of [
    ['kitchens', 'SUSPEND'], ['kitchens', 'REINSTATE'],
    ['location-requests', 'APPROVE'], ['location-requests', 'REJECT'],
  ]) {
    const result = await admin({ ...approval, action, type, reason, unexpected: true }, cookie);
    assert.deepEqual(await result.json(), { saved: true });
    assert.deepEqual(requests.at(-1), {
      path: '/admin/' + type + '/' + applicationId, auth: 'Bearer ' + staffToken,
      body: { action, ...(['REJECT', 'SUSPEND'].includes(action) && { reason }),
        ...(action === 'APPROVE' && { verified: true }),
 },
    });
  }
  const checks = { phone:true, location:true, licensing:true, tax:true, documents:['Business registration','Pickup handover'] };
  const verification = { ...approval, action:'RECORD_VERIFICATION', checks, evidence:reason, version:2 };
  for (const invalid of [{ latitude:91 }, { version:-1 }, { checks:{ ...checks, tax:false } }, { evidence: 'no' }]) {
    assert.equal((await admin({ ...verification, ...invalid }, cookie)).status, 400);
  }
  for (const [action, fields] of [
    ['START_REVIEW', {}], ['REQUEST_VERIFICATION', {}],
    ['RECORD_VERIFICATION', { latitude:17.2, longitude:78.9, checks, evidence:reason }],
    ['REQUEST_INFORMATION', { message:reason }],
    ['REJECT', { reasonCode:'INCORRECT_DETAILS', remedy:'CORRECT', message:reason, evidence:reason }],
    ['RESOLVE_APPEAL', { decision:'REOPEN', message:reason, evidence:reason }],
    ['APPROVE', {}],
  ]) {
    const body = { action, version:3, ...fields };
    const result = await admin({ ...body, type:'applications', id:applicationId, actorId:'fake', phone:'private' }, cookie);
    assert.deepEqual(await result.json(), { saved:true });
    assert.deepEqual(requests.at(-1), { path:'/admin/applications/' + applicationId, auth:'Bearer ' + staffToken, body });
  }
  const controls = await fetch(origin + '/admin/api?view=controls', {headers:{Cookie:cookie}});
  assert.equal(controls.status, 200);
  assert.equal(requests.at(-1).path, '/admin/kitchen-controls');
  for (const action of ['VERIFY_PAYOUT','REJECT_PAYOUT','HOLD','RELEASE','BAN','UNBAN','APPROVE_PHOTO','REJECT_PHOTO']) {
    const body = { version:1, kitchenId:'demo', action, reason, ...(action.endsWith('_PHOTO') && { photoId:'photo-1' }) };
    const input = { ...body, type:'controls', actorId:'fake', canVerify:true };
    assert.equal((await admin(input)).status, 401);
    assert.equal((await admin({ ...input, reason:'x' }, cookie)).status, 400);
    assert.equal((await admin(input, cookie)).status, 200);
    assert.deepEqual(requests.at(-1), { path:'/admin/kitchen-controls', auth:'Bearer ' + staffToken, body });
  }
  for (const [type,body] of [
    ['orders',{action:'DETAIL',id:'order-1'}],
    ['orders',{action:'REPORT',id:'order-1',requestId:randomUUID(),topic:'ORDER',message:'An internal report'}],
    ['customers',{ action:'SEARCH', phone:'+919876543210' }],
    ['customers',{ action:'ISSUE', version:0, customerId:'user:test', kind:'BAN', reason, message:reason, evidence:reason }],
    ['customers',{ action:'REVIEW_CLOSURE', version:1, id:'closure', reason }],
    ['support',{ action:'ASSIGN', version:1, id:'case', ownerId:null }],
    ['support',{ action:'NOTE', version:1, id:'case', message:reason }],
    ['support',{ action:'UPDATE', version:2, id:'case', status:'RESOLVED', message:reason }],
    ['finance',{ action:'EXPORT', period:'FY', date:'2026-03-31', kitchenId:'demo' }],
    ['finance',{ action:'RECONCILE', id:'42', requestId:randomUUID(), amount:-4210, reference:'Provider #3', bankReference:'SIM/12' }],
  ]) {
    const input = { ...body, type, actor:'untrusted', verified:true, refundPaise:100 };
    assert.equal((await admin(input)).status,401);
    assert.equal((await admin(input,cookie,'https://other.invalid')).status,403);
    assert.equal((await admin(input,cookie)).status,200);
    assert.deepEqual(requests.at(-1), { path:'/admin/' + type, auth:'Bearer ' + staffToken, body });
  }
  const orders = await fetch(origin + '/admin/api?view=orders',{ headers:{ Cookie:cookie } });
  assert.equal(orders.status,200);
  assert.match(orders.headers.get('cache-control'), /no-store/);
  assert.equal(requests.at(-1).path,'/admin/orders');
  const finance = await fetch(origin + '/admin/api?view=finance',{ headers:{ Cookie:cookie } });
  assert.equal(finance.status,200);
  assert.match(finance.headers.get('cache-control'), /no-store/);
  assert.deepEqual(requests.at(-1), { path:'/admin/finance', auth:'Bearer ' + staffToken, body:{action:'REPORT',period:'MONTH'} });
  for (const [view,path] of [['pricing','/admin/pricing'],['setup','/admin/commercial/work']]) {
    const endpoint = origin + '/admin/api?view=' + view;
    assert.equal((await fetch(endpoint)).status,401);
    const response = await fetch(endpoint,{headers:{Cookie:cookie}});
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.deepEqual(requests.at(-1),{path,auth:'Bearer ' + staffToken,body:view === 'pricing' ? {action:'DESK'} : ''});
    const body = view === 'pricing' ? {action:'APPROVE',requestId:randomUUID(),reason,catalogVersion:'v2'}
      : {action:'DELIVER_SETUP',requestId:randomUUID(),reason,version:0,kitchenId:'test',id:'setup-1'};
    const input = {...body,type:view,actorId:'forged',demo:true,platformFeePaise:0};
    assert.equal((await admin(input)).status,401);
    assert.equal((await admin(input,cookie,'https://other.invalid')).status,403);
    assert.equal((await admin(input,cookie)).status,200);
    assert.deepEqual(requests.at(-1),{path,auth:'Bearer ' + staffToken,body});
  }
  assert.equal((await admin({type:'setup',action:'DESK',kitchenId:'unit-2'},cookie)).status,200);
  assert.equal(requests.at(-1).path,'/admin/commercial/work?kitchenId=unit-2');
  const settlements = await fetch(origin + '/admin/api?view=settlements',{ headers:{ Cookie:cookie } });
  assert.equal(settlements.status,200);
  assert.match(settlements.headers.get('cache-control'), /no-store/);
  assert.deepEqual(requests.at(-1), { path:'/admin/settlements', auth:'Bearer ' + staffToken, body:{action:'DESK'} });
  for (const resource of ['PAYOUT','REFUND']) {
    const body = {action:'APPROVE',kitchenId:'kitchen-2',requestId:randomUUID(),id:'test-record',version:1};
    const input = {...body,type:'settlements',resource,approvedBy:'forged',amountPaise:12345};
    assert.equal((await admin(input)).status,401);
    assert.equal((await admin(input,cookie,'https://other.invalid')).status,403);
    assert.equal((await admin({...input,version:null},cookie)).status,400);
    assert.equal((await admin(input,cookie)).status,200);
    assert.deepEqual(requests.at(-1), { path:'/admin/settlements', auth:'Bearer ' + staffToken, body:{...body,type:resource} });
  }
  for (const type of ['orders','customers','support','finance','settlements','pricing','setup']) {
    assert.equal((await admin({type,action:'REFUND',id:'case',version:1},cookie)).status,400);
  }
  apiError = 'PARTNER_OPEN_PICKUPS';
  const blocked = await admin({ ...approval, type: 'location-requests' }, cookie);
  apiError = null;
  assert.match((await blocked.json()).error, /outstanding pickups/);
  assert.equal((await admin({ action: 'LOGOUT' }, cookie)).status, 200);
  assert.equal((await admin(null, cookie)).status, 401);
  assert.equal((await admin({ action: 'BOOTSTRAP' }, cookie)).status, 400);
  const activation = await admin({ action: 'START', inviteToken: 'invite', password, role:'OWNER' });
  assert.deepEqual(await activation.json(), { confirmationToken:'confirm', secret:'example' });
  assert.deepEqual(requests.at(-1), { path: '/admin/auth/activate/start', auth: undefined, body: {inviteToken:'invite', password} });
  assert.equal((await fetch(origin + '/admin/api?view=bootstrap', {headers:{Cookie:cookie}})).status, 400);
  assert.equal(requests.some(entry => entry.auth === 'Bearer ' + token), false);
});

test('rider uses a separate HttpOnly session and local scoped requests', async () => {
  const page = await fetch(origin + '/rider');
  assert.match(await page.text(), /Checking rider access/);
  const route = origin + '/rider/api';
  assert.equal((await fetch(route)).status,401);
  const list = await (await fetch(route + '?view=zones')).json();
  assert.deepEqual(list,{zones:[{id:'test-hyd',name:'Hyderabad'}]});
  function post(body,cookie = '',source = origin) {
    return fetch(route,{method:'POST',headers:{Origin:source,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)});
  }
  const signIn = {action:'LOGIN',phone:'+919876500001',password:'Test rider password'};
  assert.equal((await post(signIn,'','https://example.invalid')).status,403);
  const signedIn = await post(signIn);
  assert.equal(signedIn.status,200);
  const cookie = signedIn.headers.get('set-cookie');
  assert.match(cookie,/HttpOnly/i);
  assert.match(cookie,/SameSite=Strict/i);
  assert.match(cookie,/Path=\/rider\/api/i);
  assert.deepEqual(await signedIn.json(),{signedIn:true});
  const session = cookie.split(';')[0];
  const desk = await fetch(route,{headers:{Cookie:session}});
  assert.deepEqual(await desk.json(),{rider:{id:'rider-test'},jobs:[],payouts:[]});
  const history = await fetch(route + '?before=older&limit=2&riderId=ignored',{headers:{Cookie:session}});
  assert.equal(history.status,200);
  assert.deepEqual(await history.json(),{rider:{id:'rider-test'},jobs:[],activeJob:null,
    history:[{id:'closed-job',status:'CLOSED'}],nextCursor:null,payouts:[]});
  assert.deepEqual(requests.at(-1),{path:'/rider/jobs?before=older&limit=2',auth:'Bearer ' + riderToken,body:''});
  assert.equal(await (await fetch(origin + '/admin/api?view=fleet',{headers:{Cookie:session}})).status,401);
  assert.equal((await post({action:'DELIVER',id:'order-01',version:1,requestId:randomUUID(),code:'1'},session)).status,400);
  assert.equal((await post({action:'LOGOUT'},session)).status,200);
  assert.deepEqual(requests.at(-1),{path:'/rider/jobs',auth:'Bearer ' + riderToken,body:{action:'LOGOUT'}});
});

test('admin and rider proxies preserve plain overload status and retry headers',async () => {
  try {
    for (const status of [429,503]) {
      overload = {status};
      const responses = await Promise.all([
        fetch(origin + '/admin/api?view=monitoring',{headers:{Cookie:'qavoo_admin=' + staffToken}}),
        fetch(origin + '/rider/api?mode=current',{headers:{Cookie:'qavoo_rider=' + riderToken}}),
        fetch(origin + '/rider/api',{
          method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:'qavoo_rider=' + riderToken},
          body:JSON.stringify({action:'DELIVER',id:'order-01',version:1,requestId:randomUUID(),code:'123456'}),
        }),
      ]);
      for (const response of responses) {
        assert.equal(response.status,status);
        assert.equal(response.headers.get('retry-after'),'17');
        assert.equal(response.headers.get('set-cookie'),null);
        assert.match((await response.json()).error,/service is busy/i);
      }
    }
  } finally { overload = undefined; }
});

test('private tracking requires a case-specific grant and keeps evidence, identity and contact fields private', async () => {
  const page = await fetch(origin + '/partner/track');
  assert.match(await page.text(), /Track your application/);
  const post = (body, cookie = '', source = origin) => fetch(origin + '/partner/track/api', {
    headers: { Origin: source, Cookie: cookie, 'Content-Type': 'application/json' },
    method:'POST', body:JSON.stringify(body),
  });
  const challenge = { action:'SEND_CODE', id:applicationId, phone:'+919876543210' };
  const view = { action:'VIEW', id:applicationId };
  assert.equal((await post(view, 'qavoo_admin=' + staffToken)).status, 401);
  assert.equal((await post(challenge, '', 'https://other.invalid')).status, 403);
  const code = await post(challenge);
  assert.deepEqual(await code.json(), { challengeToken:'challenge' });
  assert.equal(requests.at(-1).auth, undefined);
  const verify = { action:'VERIFY_CODE', challengeToken:'challenge', code:'123456' };
  assert.equal((await post({ ...verify, code:'999999' })).status, 401);
  const verified = await post(verify);
  assert.equal(verified.status, 200);
  assert.match(verified.headers.get('cache-control'), /no-store/);
  const setCookie = verified.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
  assert.match(setCookie, /Path=\/partner\/track\/api/i);
  const cookie = setCookie.split(';')[0];
  const result = await verified.text();
  assert.ok(!result.includes(caseToken));
  assert.doesNotMatch(result, /secret|internal only|private|reviewerId/);
  assert.match(result, /INFORMATION_REQUIRED/);
  assert.equal((await post({ ...view, id:randomUUID() }, cookie)).status, 401);
  assert.equal((await post(view, cookie)).status, 200);
  assert.equal(requests.at(-1).auth, 'Bearer ' + caseToken);
  assert.equal((await admin(null, cookie)).status, 401);
  for (const action of ['CORRECT','REAPPLY','APPEAL']) {
    const body = { action, version:1, ...(action === 'APPEAL' ? { reason:'Please review the new location.' } : { fields:{ address:'New Street 123' } }) };
    const input = { ...body, id:applicationId, reviewerId:'fake' };
    if (body.fields) input.fields = { ...body.fields, status:'APPROVED', phone:'+919876543210' };
    assert.equal((await post(input, cookie)).status, 200);
    assert.deepEqual(requests.at(-1), { path:'/partner/applicant', auth:'Bearer ' + caseToken, body });
  }
  assert.equal((await post({ ...view, action:'APPROVE' }, cookie)).status, 400);
  const logout = await post({ ...view, action:'LOGOUT' }, cookie);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
});

test('keeps unsynced contacts private and retries only the original request with global access',async () => {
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
  const challenge = await (await admin({action:'LOGIN',email:'operator@example.test',password})).json();
  const logged = await admin({...challenge,action:'MFA',code:'123456'});
  const cookie = logged.headers.get('set-cookie').split(';')[0];
  const queue = async () => (await fetch(origin + '/admin/api?view=support',{ headers:{ Cookie:cookie } })).json();
  const sync = { type:'support',action:'SYNC_CONTACTS' };
  staffScope = 'KITCHEN';
  assert.equal((await queue()).queuedContacts,undefined);
  assert.equal((await admin(sync,cookie)).status,403);
  staffScope = 'GLOBAL';
  assert.equal((await queue()).queuedContacts,1);
  assert.deepEqual(await (await admin(sync,cookie)).json(),{remaining:0});
  assert.deepEqual(requests.at(-1),{ path:'/support/contact',auth:undefined,body:{
    requestId:form.get('submissionId'), name:fields.name,email:fields.email,phone:'+919876543210',
    app:'customer', topic:'DELAYED_REFUND',message:fields.message,
  }});
  assert.ok((await (await fetch(receipt)).text()).includes(contactId));
  assert.equal((await queue()).queuedContacts,0);
  await admin({action:'LOGOUT'},cookie);
});
