# Qavoo website

The promotional website uses the Next.js App Router. It includes the homepage, About and Mission, FAQ, Contact and office information, kitchen partner application, Terms and Conditions, and separate privacy pages for each app and the website.

## Run locally

Requires Node.js 22.13 or later. Run these commands from this directory.

```sh
npm ci
npm run dev
```

Open [the local website](http://127.0.0.1:4177). Run `npm run build && npm test` to check the production build and forms. Use `npm run submissions` from the server workspace to read contact messages and historical partner enquiries. The command displays submitted contact details, so run it in a private terminal.

## Local partner onboarding

Run the local Qavoo API and set these server environment variables before starting Next.js. Keep credentials outside version control.

- `QAVOO_API_URL` is the loopback origin of the API, including its port.
- `QAVOO_ADMIN_TOKEN` must match the backend’s randomly generated admin token of 32–256 URL-safe characters.
- `QAVOO_ADMIN_PASSWORD` is a separate, random operator password of at least 16 characters.

[Kitchen applications](http://127.0.0.1:4177/partner) go directly from the website server to the same intake as the Partner app. The website displays the reference after the service accepts the application. The local website inbox does not store a second copy.

Open [Kitchen reviews](http://127.0.0.1:4177/admin) and sign in with the operator password. Check the applicant’s phone and address independently, confirm the map pin, then approve or give a rejection reason. Review relocation requests under **Location changes**. Use **Kitchens** to suspend or restore access. Application and location counters show pending reviews. Select **All statuses** to see completed reviews.

This dashboard uses a single loopback-only process. Sign-out, expiry after one hour, and restarting Next.js invalidate sessions. Keep admin credentials off public deployments. Hosted use would require a separate access design with individual operator identities.

## Hosting notes

Run `npm run build` and `npm start` on a Node.js host with a persistent filesystem. The start script binds to loopback on port 4177. Set `QAVOO_WEBSITE_DB` to a private, persistent filesystem path or use the default `.data/submissions.sqlite`. An HTTPS reverse proxy should preserve the external host so Next.js can validate the origin of form submissions. Contact messages and deletion requests use Server Actions and SQLite. Partner applications require the local API described above.

## Before launch

Confirm the office street address, legal business and grievance contact details, and public app download links. Review the terms and privacy disclosures against the confirmed company, privacy contact, live service providers, and retention and deletion practices. The Hyderabad map link leads to the city area.

The customer app links to `https://qavoo.vercel.app/privacy/customer`, and the partner app links to `https://qavoo.vercel.app/privacy/partner`. Deploy the site and verify both URLs without signing in before adding them to the corresponding Play Console listings. The website forms use the separate notice at `/privacy`.

The apps already accept the approved page URL at build time with `--dart-define=QAVOO_TERMS_URL=https://YOUR-DOMAIN/terms`. Keep using the existing placeholder until the public legal page is approved.

Set `QAVOO_GOOGLE_PLAY_URL` and `QAVOO_APP_STORE_URL` to the public listings for the customer app, then rebuild the site. Each store shows “Coming soon” until its listing URL is configured.

## Account deletion requests

The public deletion request URL is `https://YOUR-DOMAIN/contact?topic=delete-account` once deployed. Contact Us also links directly to the form. It accepts requests for Qavoo and Qavoo Partner and assigns each request a reference.

Requests appear in `npm run submissions` under the topic `Delete account request`. An operator needs to monitor this inbox, verify account ownership, and process account and associated data deletion. Form submission itself only records the request. Before app-store submission, connect the apps’ in-app account deletion entry points and confirm the operational process and published retention details.

## Homepage image

`public/assets/hyderabad-biryani-hero.jpg` was generated with the built-in ImageGen tool.

> Use case: ads-marketing. Asset type: full-bleed wide landing page hero photograph for an Indian home-cooked food marketplace. Wide cinematic landscape frame. A generous hand-thrown dark clay bowl of real Hyderabad vegetable biryani dominates the right half, long amber basmati grains, fresh mint, crisp fried onions, softly lit appetizing texture. A small stainless cup of cucumber raita and a folded linen napkin glimpse at the edge, with the lived-in warmth of a contemporary Hyderabad home kitchen. View from a slightly elevated 35 degree angle, tight editorial photography, natural shallow depth of field, low warm side light, restrained deep red and clay tones. Keep the left half visually quiet and dark warm charcoal/chili red with dark immaterial tabletop shadow, creating clear negative space for separate white website copy. On a vertical center crop the rice bowl and kitchen texture are still recognizable. Authentic delicious food texture and real photography. Full-bleed, no borders, no text, no marks, no logo, no watermark.
