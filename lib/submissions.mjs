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
  '/contact': [...commonFields, ['topic', 'Topic', 60, true], ['message', 'Message', 1600, true]],
  '/partner': [
    ...commonFields,
    phoneField,
    ['kitchen', 'Kitchen name', 100, true],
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
  if (values.mapLink && !googleMapLink(values.mapLink)) errors.push('Enter an HTTPS Google Maps link.');
  if (values.fssai && !/^\d{14}$/.test(values.fssai)) errors.push('Enter a 14-digit FSSAI number.');
  if (deleteAccount && values.app && !accountApps.includes(values.app)) {
    errors.push('Choose the Qavoo app linked to the account.');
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
    receipt(path, id) {
      const record = lookup.get(id);
      if (record?.path === path) return { deleteAccount: record.topic === accountDeletionTopic };
    },
    list() {
      return list.all().map((row) => ({ ...row, fields: JSON.parse(row.fields) }));
    },
    close() {
      database.close();
    },
  };
}
