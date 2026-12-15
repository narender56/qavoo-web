import { businessTypes, taxStatuses } from './kitchen-application.mjs';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { googleMapLink } from './map-link.mjs';
import { accountApps, accountDeletionTopic, contactTopics } from './contact-topics.mjs';

export const submissionIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

const commonFields = [
  ['name', 'Full name', 100, true],
  ['email', 'Email address', 254, true],
];
const phoneField = ['phone', 'Indian mobile number', 10, true];
const accountDeletionFields = [...commonFields, phoneField, ['app', 'Qavoo app', 20, true]];

const formFields = {
  '/contact': [...commonFields, ['phone', 'Indian mobile number', 10, false], ['app', 'Qavoo app', 20, false], ['topic', 'Topic', 60, true], ['message', 'Message', 1600, true]],
  '/partner': [
    ...commonFields,
    phoneField,
    ['kitchen', 'Kitchen name', 100, true],
    ['businessType', 'Business type', 24, true],
    ['taxStatus', 'GST registration', 24, true],
    ['locality', 'Locality and city', 120, true],
    ['cuisine', 'What do you cook?', 120, true],
    ['address', 'Full kitchen address', 500, true],
    ['mapLink', 'Google Maps link', 500, false],
    ['fssai', 'FSSAI number', 14, false],
  ],
};

export const formPath = (path) => Object.hasOwn(formFields, path);

export function validateSubmission(path, fields, { deleteAccount = false } = {}) {
  const text = (key) => {
    const value = fields.get(key);
    return typeof value === 'string' ? value : '';
  };
  const values = {
    submissionId: text('submissionId'),
    consent: text('consent') === 'yes' ? 'yes' : '',
  };
  if (deleteAccount) values.topic = accountDeletionTopic;
  const errors = [];
  for (const [key, label, max, required] of deleteAccount ? accountDeletionFields : formFields[path]) {
    const value = text(key).trim();
    values[key] = value.slice(0, max);
    if (!value && required) errors.push(`${label} is required.`);
    if (value.length > max) errors.push(`${label} must be ${max} characters or fewer.`);
  }

  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.push('Enter a valid email address.');
  }
  if (values.phone && !/^[6-9]\d{9}$/.test(values.phone)) {
    errors.push('Enter a 10-digit Indian mobile number.');
  }
  if (values.businessType && !Object.hasOwn(businessTypes, values.businessType)) errors.push('Choose a business type.');
  if (values.taxStatus && !Object.hasOwn(taxStatuses, values.taxStatus)) errors.push('Choose a GST registration status.');
  if (values.mapLink && !googleMapLink(values.mapLink)) errors.push('Enter an HTTPS Google Maps link.');
  if (values.fssai && !/^\d{14}$/.test(values.fssai)) errors.push('Enter a 14-digit FSSAI number.');
  if (values.app && !accountApps.includes(values.app)) {
    errors.push('Choose the Qavoo app linked to the account.');
  }
  if (path === '/contact' && !deleteAccount) {
    if (values.message && values.message.length < 10) errors.push('Use at least 10 characters for your message.');
    if (values.phone && !values.app) errors.push('Choose the app that uses this mobile number.');
  }
  if (!deleteAccount && path === '/contact' && values.topic && !contactTopics.includes(values.topic)) {
    errors.push('Choose an available topic.');
  }
  if (!values.consent) errors.push(deleteAccount
    ? 'Confirm that you want to request deletion of this account.'
    : 'Confirm that we can use these details to respond.');
  if (!submissionIdPattern.test(values.submissionId) || fields.get('companyWebsite')) {
    errors.push('Open the form again and retry.');
    values.submissionId = undefined;
  }
  return { errors, values };
}

export function openSubmissions(filename = process.env.QAVOO_WEBSITE_DB ?? resolve('.data/submissions.sqlite')) {
  if (filename !== ':memory:') {
    mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
    closeSync(openSync(/* turbopackIgnore: true */ filename, 'a', 0o600));
  }
  const database = new DatabaseSync(filename);
  database.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY NOT NULL,
      path TEXT NOT NULL CHECK (path IN ('/contact', '/partner')),
      fields TEXT NOT NULL,
      received_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS support_outbox (
      id TEXT PRIMARY KEY NOT NULL REFERENCES submissions(id),
      case_id TEXT,
      attempted_at TEXT
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS enqueue_contact AFTER INSERT ON submissions
      WHEN NEW.path = '/contact'
      BEGIN INSERT INTO support_outbox(id) VALUES(NEW.id); END;
  `);
  const insert = database.prepare(
    'INSERT INTO submissions (id, path, fields, received_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING',
  );
  const lookup = database.prepare("SELECT path, json_extract(fields, '$.topic') AS topic FROM submissions WHERE id = ?");
  const list = database.prepare('SELECT id, path, fields, received_at FROM submissions ORDER BY received_at DESC');

  return {
    add(path, { submissionId, ...fields }) {
      insert.run(submissionId, path, JSON.stringify(fields), new Date().toISOString());
      const previous = lookup.get(submissionId);
      return previous?.path === path
        && (previous.topic === accountDeletionTopic) === (fields.topic === accountDeletionTopic);
    },
    has(path, id) {
      return lookup.get(id)?.path === path;
    },
    pendingContacts(id = null, limit = 1) {
      return database.prepare(`SELECT s.id, s.fields FROM support_outbox o JOIN submissions s USING(id)
        WHERE o.case_id IS NULL AND (s.id = ? OR ? IS NULL)
        ORDER BY o.attempted_at, s.received_at LIMIT ?`)
        .all(id, id, limit).map(row => ({ id: row.id, fields: JSON.parse(row.fields) }));
    },
    recordAttempt(id, caseId) {
      database.prepare('UPDATE support_outbox SET case_id = ?, attempted_at = ? WHERE id = ? AND case_id IS NULL')
        .run(caseId || null, new Date().toISOString(), id);
    },
    pendingCount() {
      return database.prepare('SELECT count(*) AS total FROM support_outbox WHERE case_id IS NULL').get().total;
    },
    receipt(path, id) {
      const record = lookup.get(id);
      if (record?.path === path) {
        const queued = database.prepare('SELECT case_id FROM support_outbox WHERE id = ?').get(id);
        return { deleteAccount: record.topic === accountDeletionTopic, caseId: queued?.case_id, pending: queued?.case_id === null };
      }
    },
    list() {
      return list.all().map((row) => ({ ...row, fields: JSON.parse(row.fields) }));
    },
    close() {
      database.close();
    },
  };
}
