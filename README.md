# Qavoo website

The promotional website uses the Next.js App Router. It includes the homepage, About and Mission, FAQ, Contact and office information, partner information, Terms and Conditions, and separate privacy pages for each app and the website.

## Hosted service configuration

Set both `QAVOO_SITE_ORIGIN` and `QAVOO_API_URL` on the server to exact HTTPS origins without a path or trailing slash. The trusted proxy must preserve the external host and protocol. Incorrect origin configuration disables upstream access. Staff sign in to a separate app on its own host. Contact and deletion submissions go directly to Support in this mode. Finance staff record verified provider references and masked destinations. A reference alone cannot authorize an actual money transfer.

## Admin monitoring

In the local [Admin dashboard](http://localhost:4178/) open **Monitoring**. Global `monitoring.read` allows viewing service reachability and eight operational queues. Visible pages request a new sample every 12 seconds. A failed refresh keeps the last sample visible and blocks intake changes until recovery.

Global `monitoring.intake` in addition to viewing access enables pause and resume across all kitchens. Enter a reason without customer or payment details, review it and confirm. Check the latest state after a conflict or interrupted request. Existing payment links, paid orders, handoffs, support and refunds continue. Alerts appear in the dashboard only.

## Run locally

Requires Node.js 22.13 or later. Run these commands from this directory.

```sh
npm ci
npm run dev
```

Open [the local website](http://127.0.0.1:4177). Run `npm run build && npm test` to check the production build and forms. Use `npm run submissions` from the server workspace to read contact messages and historical partner enquiries. The command displays submitted contact details, so run it in a private terminal.

## Local partner onboarding

Use the apps checkout’s `node tool/partner_local.mjs` launcher for first-time staff setup. Alternatively, start the local Orders service with staff access configured as described in the backend README and set only `QAVOO_API_URL` to its loopback origin before starting Next.js. The website must never receive the owner bootstrap token or the authenticator encryption key.

Kitchens and delivery partners sign up in the Qavoo Partner app; the website has no sign-up form. [Join as a partner](http://127.0.0.1:4177/join) covers both. [The kitchen page](http://127.0.0.1:4177/partner) shows published pricing, the kitchen rules and how to sign up in the app.

Authorized staff open [Incoming requests](http://localhost:4178/kitchens/requests/incoming) to see the source, submitted details and any documents. **Complete application** prefills the five Admin steps. Applicants log in to the Qavoo Partner app to see their status; the website has no status page.

[Kitchen terms and food safety](http://127.0.0.1:4177/partner/kitchen-terms) lives in `lib/kitchen-terms.mjs`. When its meaning changes, raise `kitchenTermsVersion` there and in `backend/src/local/kitchen-terms.ts`. Kitchens that have not gone live must then accept the new version. The wording is a draft and needs a lawyer’s review before launch.

[FSSAI and kitchen approval](http://127.0.0.1:4177/partner/fssai) explains what FSSAI is, how a kitchen gets it and what staff check before approval. The limits and fees come from FSSAI’s [order of 13 March 2026](https://fssai.gov.in/docs/food-law/advisory/69b4054bb6cd6Order%20dated%2013thMarch2026_Revised%20Turnover%20threshold.pdf) and [FAQ of 27 March 2026](https://fssai.gov.in/upload/advisories/2026/03/69c6a23234827order_27032026.pdf). Check them again before launch.

[GST and FSSAI numbers](http://127.0.0.1:4177/gst) lists Qavoo’s food licence and its GST number for each state from `lib/gst-numbers.mjs`. The licence, also shown in the footer, and Telangana are marked examples. Set their `number` to the real ones before launch.

[Delivery partner terms](http://127.0.0.1:4177/partner/delivery-terms) live in `lib/delivery-terms.mjs`. People sign up as delivery partners in the Partner app only. When the wording changes, raise the version there, in `backend/src/local/delivery-partners.ts` and in `apps/partner/lib/delivery_partner_form.dart`. These terms also need a lawyer’s review.

For local retries, set the same absolute `QAVOO_WEBSITE_DB` path in both apps. The launcher handles this automatically. With local configuration the dashboard accepts loopback requests only. A one-hour HTTP-only cookie carries an individual backend session. Sign-out, expiry, employee disablement and session revocation invalidate access. Owner-only access controls include department creation, role configuration, invitations and grant expiry. Scopes cover global, kitchen and department access. No email is sent. Keep the private invitation out of URLs and logs.

## Hosting notes

Run `npm run build` and `npm start` on a Node.js host with a persistent filesystem. The start script binds to loopback on port 4177. Set `QAVOO_WEBSITE_DB` to a private, persistent filesystem path or use the default `.data/submissions.sqlite`. An HTTPS reverse proxy should preserve the external host so Next.js can validate the origin of form submissions. Local contact messages and deletion requests use Server Actions and SQLite. The short enquiry form requires a backend that supports `POST /partner/onboarding-requests`. This route is currently available in the local Orders service.

## Before launch

Confirm the office street address, legal business and grievance contact details, and public app download links. Review the terms and privacy disclosures against the confirmed company, privacy contact, live service providers, and retention and deletion practices. The Hyderabad map link leads to the city area.

The customer app links to `https://qavoo.vercel.app/privacy/customer`, and the partner app links to `https://qavoo.vercel.app/privacy/partner`. Deploy the site and verify both URLs without signing in before adding them to the corresponding Play Console listings. The website forms use the separate notice at `/privacy`.

The apps already accept the approved page URL at build time with `--dart-define=QAVOO_TERMS_URL=https://YOUR-DOMAIN/terms`. Keep using the existing placeholder until the public legal page is approved.

Copy `.env.example` to `.env` and fill in the store links: `QAVOO_GOOGLE_PLAY_URL` and `QAVOO_APP_STORE_URL` for the customer app, `QAVOO_PARTNER_GOOGLE_PLAY_URL` and `QAVOO_PARTNER_APP_STORE_URL` for the partner app. Restart the site, or redeploy it on Vercel, after a change. Only full `https://` links are used. Each store shows “Coming soon” until its link is set. A link published in Admin is used before the one in `.env`.

## Account deletion requests

The public deletion request URL is `https://YOUR-DOMAIN/contact?topic=delete-account` once deployed. Contact Us also links directly to the form. It accepts requests for Qavoo and Qavoo Partner and assigns each request a reference.

In local mode, new contacts and deletion requests are saved locally and forwarded to the local support service. Website requests start as unverified. A signed-in person who provided the matching registered number and app can claim the receipt in that app. Staff can read the original web message and contact details, which stay private even after a claim. A website submission cannot close or delete an account.

When the service is offline, the receipt shows a website reference. A global support manager with read access can retry up to ten queued requests at a time from **Support desk**. Reopening the receipt shows the case reference after sync. Older submissions remain in the private website inbox and are not automatically imported.

## Local publishing

[Qavoo Admin](http://localhost:4178/) runs independently. The public website has no staff pages or staff API. Open **Settings → Content & campaigns** with a staff session and global publishing access. An author previews and submits settings, website content, coupons or opt-in inbox messages. A different employee approves the change. Scheduling uses India time in the editor and UTC instants in the API. Copy a previous version into a new draft to roll back a live setting.

Public pages read approved fields from `GET /published` and the public Launch catalog. Keep draft history and employee review information inside the staff workspace. Registration pauses preserve the application status page and account deletion access. Use `npm test` and `npm run build` for local checks.

## Local service desk

In the separate [Admin app](http://localhost:4178/operations/customers), **Customers** shows masked accounts, notices, independent ban and appeal reviews, and history according to the operator’s access. **Account requests** previews holds and retained records for authenticated requests. Reviewing a request marks it ready for manual follow-up and does not erase records. **Support desk** separates staff notes from in-app replies. Only a verified case can receive a reply. Assignment, status changes and first response targets require their own permissions. The desk cannot change payments, send external messages or initiate refunds.

## Homepage image

`public/assets/hyderabad-biryani-hero.jpg` was generated with the built-in ImageGen tool.

> Use case: ads-marketing. Asset type: full-bleed wide landing page hero photograph for an Indian home-cooked food marketplace. Wide cinematic landscape frame. A generous hand-thrown dark clay bowl of real Hyderabad vegetable biryani dominates the right half, long amber basmati grains, fresh mint, crisp fried onions, softly lit appetizing texture. A small stainless cup of cucumber raita and a folded linen napkin glimpse at the edge, with the lived-in warmth of a contemporary Hyderabad home kitchen. View from a slightly elevated 35 degree angle, tight editorial photography, natural shallow depth of field, low warm side light, restrained deep red and clay tones. Keep the left half visually quiet and dark warm charcoal/chili red with dark immaterial tabletop shadow, creating clear negative space for separate white website copy. On a vertical center crop the rice bowl and kitchen texture are still recognizable. Authentic delicious food texture and real photography. Full-bleed, no borders, no text, no marks, no logo, no watermark.

## Local order monitor

The **Orders** tab requires both operations and order access for the same kitchen. Search by exact order ID, kitchen name or visible provider reference. The list and selected record refresh every 15 seconds while the tab is visible. Staff can pause updates and refresh manually. Payment, location, support and dispute details depend on staff access.

With both support read and management access, use **Report an exception** to preview a private note on a linked customer case. Repeating the same submission uses the same request ID while the draft remains open. Use the Support desk for customer replies. Staff cannot confirm, cancel, complete or refund orders from this screen.

## Local finance

Open **Finance** with a global or kitchen-scoped `finance.read` grant. The date selector uses IST, Monday weeks and April–March financial years. Company results and expense workflow need global access. Grant `finance.export` separately. The CSV and print-to-PDF report share an authorised snapshot. Report dates apply to posted activity by event date, while unresolved matches and the expense workflow cover all dates.

For local expense operations, grant global finance read plus the required actions from `finance.submit`, `finance.review`, `finance.approve`, `finance.pay` and `finance.reconcile`. Use a different employee for review and approval from the employee who prepared the expense. Only use simulated receipt and transfer references.

## Local payouts and refunds

Open **Settlements** and choose a kitchen. The monthly payout preview shows the local cutoff, eligible orders, excluded handoffs, returns, offsets and outstanding debit. Use only a masked demo destination. Preparing a batch reserves its balances. A different employee approves the draft before submission. A zero transfer applies offsets without submitting a payment.

Under **Refunds & chargebacks**, use an exact order ID, amount and unique simulated evidence reference. Approved refunds proceed to simulated submission. Approved chargebacks need bank reversal evidence. For an unknown outcome, check the original attempt before taking further action. Repeating the same confirmation within an open form reuses its request ID.

Confirmed transfers, returns and recoveries link to **Finance → Reconciliation**. An authorized reconciler enters the signed amount and a separate simulated bank reference. Confirmation and bank matching are distinct. No external payment, refund or bank request is sent.

### Launch pricing and setup services

The public partner page, terms and FAQ read only free Launch details and customer fee facts from the local published catalog. If the service is offline, the free application stays available and the page points applicants to Partner for current terms. A query string cannot enable an unpublished offer.

On the authenticated local dashboard, **Pricing** shows a private preview and version history. Global pricing readers can inspect it. Submitters draft tax-inclusive one-time totals and terms for new agreements. A second employee with approval access must publish or schedule changes. Copy an earlier version to a new draft to restore it. Existing receipts and accepted terms stay attached to their original versions.

**Setup services** shows scoped work and renewal tests. The local backend flag `QAVOO_LOCAL_SETUP_DEMO=1` enables simulated actions for authorised staff and approved kitchens. It stays off by default. Use synthetic provider references and evidence only. Reconcile capture and refund separately from delivery. Confirmed amounts remain deferred until setup delivery. Renewal fixtures are independent of Launch and the journal. No live provider or public paid checkout is connected.
