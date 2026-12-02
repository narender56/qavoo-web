import { openSubmissions } from '../lib/submissions.mjs';

const store = openSubmissions();
try {
  console.log(JSON.stringify(store.list(), null, 2));
} finally {
  store.close();
}
