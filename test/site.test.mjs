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
const requests = [];
let apiError;
const api = createBackend(async (req, res) => {
  let payload = '';
  for await (const chunk of req) payload += chunk;
  requests.push({ path: req.url, auth: req.headers.authorization, body: payload && JSON.parse(payload) });
  res.setHeader('content-type', 'application/json');
  if (apiError) {
    res.statusCode = 409;
    res.end(JSON.stringify({ code: apiError, message: 'Sensitive backend detail' }));
  } else if (req.url === '/partner/applications') {
    res.end(JSON.stringify({ id: applicationId, status: 'PENDING' }));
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
  } else if (req.url === '/admin/partners') {
    res.end(JSON.stringify({ applications: [{ id: applicationId }], kitchens: [], requests: [] }));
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

test('sends validated applications to the common intake and shows only a pending receipt', async () => {
  const fields = {
    name: 'Test chef', email: 'qa@example.invalid', phone: '9876543210', kitchen: 'Test Kitchen',
    locality: 'Hyderabad', cuisine: 'Test dishes', address: '24 Test Street',
    consent: 'yes', mapLink: 'https://maps.app.goo.gl/example', fssai: '01234567890123',
  };
  const form = await nativeForm('/partner', fields);
  const count = requests.length;
  for (const [field, invalid, expected] of [
    ['kitchen', '', /Kitchen name is required/],
    ['address', ' ', /Full kitchen address is required/],
    ['mapLink', 'https://www.google.com.evil.example/maps', /HTTPS Google Maps/],
    ['fssai', '123', /14-digit FSSAI/],
  ]) {
    form.set(field, invalid);
    assert.match(await (await submit('/partner', form)).text(), expected);
    form.set(field, fields[field]);
  }
  assert.equal(requests.length, count);
  apiError = 'INTERNAL';
  const unavailable = await (await submit('/partner', form)).text();
  apiError = null;
  assert.match(unavailable, /partner service is unavailable/);
  assert.doesNotMatch(unavailable, /Application received|Sensitive backend detail/);
  const html = await (await submit('/partner', form)).text();
  assert.match(html, /Application received/);
  assert.match(html, /Pending review/);
  assert.ok(html.includes(applicationId));
  assert.doesNotMatch(html, /qa@example.invalid|9876543210/);
  assert.deepEqual(requests.at(-2), requests.at(-1));
  assert.deepEqual(requests.at(-1), {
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
  const reason = 'Please supply an accurate address.';
  for (const [type, action] of [
    ['applications', 'APPROVE'], ['applications', 'REJECT'], ['kitchens', 'SUSPEND'], ['kitchens', 'REINSTATE'],
    ['location-requests', 'APPROVE'], ['location-requests', 'REJECT'],
  ]) {
    const result = await admin({ ...approval, action, type, reason, unexpected: true }, cookie);
    assert.deepEqual(await result.json(), { saved: true });
    assert.deepEqual(requests.at(-1), {
      path: '/admin/' + type + '/' + applicationId, auth: 'Bearer ' + staffToken,
      body: { action, ...(['REJECT', 'SUSPEND'].includes(action) && { reason }),
        ...(action === 'APPROVE' && { verified: true }),
        ...(action === 'APPROVE' && type === 'applications' && { latitude: 17.2, longitude: 78.9 }) },
    });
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
