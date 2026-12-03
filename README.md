<div align="center">
  <img src="./public/favicon.svg" alt="ENC Academy logo" width="76" height="76">
  <h1>ENC Academy</h1>
  <p><strong>A modern school management platform for staff, students, and families.</strong></p>
  <p>
    <a href="https://enccollege.vercel.app/">Visit the academy</a> ·
    <a href="https://enccollege.vercel.app/admin">Staff portal</a> ·
    <a href="https://enccollege.vercel.app/portal">Student portal</a> ·
    <a href="https://enccollege.vercel.app/project">Project guide</a>
  </p>
  <p>
    <img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24.x-339933?logo=node.js&logoColor=white">
    <img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white">
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
    <img alt="Firebase" src="https://img.shields.io/badge/Firebase-Auth%20%26%20Firestore-FFCA28?logo=firebase&logoColor=black">
  </p>
</div>

> **Project guide:** Explore the [pseudocode and flowchart](https://enccollege.vercel.app/project)
> for an overview of the public website, staff workspace, student portal, and data flows.

## At a glance

| Public website | Staff workspace | Student portal | Project guide |
| --- | --- | --- | --- |
| [enccollege.vercel.app](https://enccollege.vercel.app/) | [Open staff portal](https://enccollege.vercel.app/admin) | [Open student portal](https://enccollege.vercel.app/portal) | [Pseudocode and flowchart](https://enccollege.vercel.app/project) |

## Contents

- [Quick start](#quick-start)
- [Install the app](#install-the-app)
- [Configure Firebase](#configure-firebase)
  - [Account service and authentication](#account-service-and-authentication)
  - [Environment variables and maintenance scripts](#environment-variables-and-maintenance-scripts)
  - [Deploy to Vercel](#deploy-to-vercel)
- [Student accounts and password recovery](#student-accounts-and-password-recovery)
- [Student registration gate](#student-registration-gate)
- [Features](#features)
- [Troubleshooting](#troubleshooting)
- [Tests and deployment](#tests-and-deployment)

## Quick start

Requires **Node.js 24 or newer**.

```powershell
npm.cmd install
# For a fresh checkout; keep an existing .env.local.
Copy-Item .env.example .env.local
# Fill in .env.local using Firebase Console > Project settings > Your apps.
npm.cmd run dev
```

| Local page | URL |
| --- | --- |
| Public website | <http://localhost:5173/> |
| Staff sign-in | <http://localhost:5173/admin> |
| Student sign-in | <http://localhost:5173/portal> |
| Project pseudocode and flowchart | <http://localhost:5173/project> |

**Try the staff demo** and **Try the student demo** use isolated sample records in this browser. Demo data is never written to Firebase. To clear the demo, remove the `enc-academy-demo-v1` and `enc-academy-demo-session` keys in browser storage.

The split-screen login uses the provided [academy banner](./public/enc_hero_banner.png). Staff sign in with their **staff ID and password**. Students sign in with their index number and password. Both IDs are resolved securely to their real Firebase email accounts on the server. Both portals are available on phones and desktops: `/admin` opens staff sign-in, `/portal` opens student sign-in, and the **Staff portal** and **Student portal** tabs switch between them.

## Install the app

Open [Enc College](https://enccollege.vercel.app/portal) and select **Install app**. Chrome and Edge can install the app on Windows, macOS and Android. On iPhone/iPad, use Safari's **Share → Add to Home Screen**. If the install prompt is unavailable, the app's install button shows the steps for your browser. The installed app opens the student portal in its own window; staff can use the same app's staff portal.

Installation uses the existing Vercel Hobby and Firebase Spark plans, without a store subscription. Login and school records require an internet connection. The [service worker](./public/sw.js) caches only a generic [offline screen](./public/offline.html) and public app icons. It never caches portal pages, JavaScript bundles, login responses, API calls or Firebase traffic. Builds generate a new offline cache revision when these public assets change; updates replace only the school's offline cache and do not reload open forms. The worker registers only in production builds, so use `npm run build` followed by `npm start` to test installation locally.

The [manifest](./public/manifest.webmanifest) controls the app name, launch URL, icons and portal shortcuts. Regenerate the PNG icons from the existing [school mark](./public/favicon.svg) with `node scripts/generate-app-icons.mjs` (requires locally installed Microsoft Edge).

After a production build, run `node tests/pwa-ui.mjs` for the [browser installation and offline checks](./tests/pwa-ui.mjs). The script starts and stops its own preview server and uses Microsoft Edge without signing in or changing school records.

## Configure Firebase

The web SDK reads its configuration from environment variables in [firebase.ts](./src/firebase.ts). Copy [.env.example](./.env.example) to `.env.local` and fill in the `VITE_FIREBASE_*` settings for **enc-school-38ec6**. The build fails with the names of any missing required settings. The web API key identifies the project and appears in the browser bundle; access is controlled by Authentication and [Firestore rules](./firestore.rules). Never put service-account private keys, passwords, or refresh tokens in a `VITE_*` variable.

1. In Firebase Console, enable **Authentication → Sign-in method → Email/Password**. Add your eventual hosting domain to Authentication's authorised domains.
2. Create a **Cloud Firestore database in Native mode**. Select the region appropriate for the school. Deploy the supplied rules before entering student information.
3. Sign in to the Firebase CLI with `npx firebase login` using an account authorised for this project. The local server uses that session in memory. Alternatively, configure `GOOGLE_APPLICATION_CREDENTIALS` with a service-account key stored outside this repository, or use Google Application Default Credentials. Keep server credentials out of the browser and source control.
4. Deploy rules and indexes with `npx firebase deploy --only firestore --project enc-school-38ec6`.
5. Start the development server and open [Staff signup](http://localhost:5173/staff-signup). Enter your full name, real email, staff ID (prefilled as `ENC-STAFF-001`), and matching passwords of at least 12 characters. Click **Create administrator account** to create the first **Super Admin** and sign in automatically.
6. Signup closes permanently after the first administrator is created. Any existing staff record or staff account also closes it. Use **Staff & Users → Create staff account** to add further staff. The temporary signup route can be removed after setup; removing staff records does not reopen signup.
7. Add the school's actual contact details in Settings and configure programme fees before registering students. Initial settings are blank and missing default programmes start with **zero fees**; existing settings and programme fees are preserved.

### Account service and authentication

[Development middleware](./server/dev-admin.mjs) provides first-admin setup and account operations while running `npm.cmd run dev` on localhost. Signup is restricted to the local machine and same-origin requests; later staff and student account operations require a verified Firebase session and the appropriate staff role. Credentials are used only by the server. The service creates real accounts in **enc-school-38ec6**.

Production staff/student ID login and account management run through the [Vercel API route](./api/functions/[name].js), using the same [account handlers](./functions/account-handlers.mjs) as local development. Firebase Authentication and Firestore remain on the **Spark free plan**. Firebase Cloud Functions and a Blaze upgrade are unnecessary. The deployed website uses Vercel's Node backend with a dedicated Firebase service account; local first-admin signup remains available only on this computer.

The backend verifies passwords through Firebase Authentication and resolves ID mappings privately. Protected account operations require a verified, non-revoked Firebase ID token and the existing staff role checks. Responses containing generated passwords use `Cache-Control: no-store`. The API does not expose first-admin setup, CLI credentials, or arbitrary account operations.

If an active staff member's private account identity document is missing, a successful staff ID/password sign-in securely recreates that link. The backend rechecks the enabled Firebase user, unique staff ID, matching email and unchanged active staff role in a transaction. Existing incompatible identities are rejected; recovery does not change passwords or grant a different role.

### Environment variables and maintenance scripts

[.gitignore](./.gitignore) excludes environment files, Vercel/Firebase local caches, and common service-account key filenames. Only the placeholder [.env.example](./.env.example) is committed. Local tools can use Application Default Credentials or your Firebase CLI login. If using a local Admin service-account JSON, store it outside this repository and reference its absolute path with `GOOGLE_APPLICATION_CREDENTIALS` in `.env.local`.

The Vercel backend uses `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` from server environment variables. Use a dedicated service account with **Firebase Authentication Admin** (`roles/firebaseauth.admin`) and **Cloud Datastore User** (`roles/datastore.user`) permissions. `FIREBASE_PROJECT_ID` must match `VITE_FIREBASE_PROJECT_ID`. Paste the complete PEM private key with actual newlines or escaped `\n` sequences. Store the private key as a **Sensitive** environment variable in Vercel. Never give these credentials a `VITE_` prefix, commit them, or paste them into browser source. `FIREBASE_WEB_API_KEY` falls back to the public `VITE_FIREBASE_API_KEY` for server password verification. No Firebase CLI login or local credential path is used by the hosted server.

Local tools load `.env.local` followed by `.env`, preserving variables already supplied by the shell. `FIREBASE_PROJECT_ID` selects the project for the [course catalogue script](./scripts/update-course-catalogue.mjs) and local server; it falls back to `VITE_FIREBASE_PROJECT_ID`. Run `npm.cmd run catalogue:check` to preview catalogue changes. Run `npm.cmd run catalogue:apply` only when ready to write the listed changes to Firestore. `FIREBASE_WEB_API_KEY` configures the local ID login service and falls back to `VITE_FIREBASE_API_KEY` locally.

### Deploy to Vercel

1. Import the GitHub repository into Vercel and use the repository root. Choose the Vite preset and Node.js **24.x**. [vercel.json](./vercel.json) configures `npm run build`, the `dist` output, SPA routes such as `/admin` and `/portal`, and security headers.
2. In **Project Settings > Environment Variables**, add the `VITE_FIREBASE_*` values from your local `.env.local` for **Production**. The required settings are `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID`. Also copy the storage bucket, messaging sender ID, and optional measurement ID. Set `VITE_ENABLE_DEMO=false` and `VITE_FIREBASE_ANALYTICS=false` unless deliberately enabling those features.
3. Add `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` for **Production** as described above. Mark the private key **Sensitive**. These variables are read only by the Node API, while the `VITE_*` configuration is public. Preview deployments should use a separate test Firebase project and service account if live account operations are needed.
4. Deploy or redeploy after saving environment variables; Vite reads public values during the build and Vercel supplies server values to API functions. Add `enccollege.vercel.app` and any custom domains to **Firebase Authentication > Settings > Authorized domains**.
5. Deploy Firestore rules/indexes as described above. Create the first administrator through the local setup service before using the hosted staff portal. Vercel serves both the website and `/api/functions/...`; the SPA rewrite excludes API requests. The setup uses Firebase Spark and Vercel Hobby quotas and does not deploy Firebase Cloud Functions.

### Student accounts and password recovery

Register the student in the admin portal. Their index number is assigned automatically in the format **ENC/YYYY/NNN**, for example `ENC/2026/001`, `ENC/2026/002` and `ENC/2026/003`. The sequence follows the UTC calendar year when the record is created; academic/examination year is stored separately. After `999`, numbering continues as `1000`. Server transactions reserve each identity uniquely, and retries reuse the same reservation. Internal database IDs stay separate from visible index numbers.

Student account emails are generated as **firstname.surname@enccollege.site**. Names are normalised; duplicate names receive variants such as `firstname.surname.2@enccollege.site`. These addresses identify Firebase accounts and do not create email inboxes. A separate optional **Contact email** receives receipt messages. Enquiry conversion preserves its real contact email.

Open the student's profile and click **Create portal account**. The generated email and index number are shown automatically. Select **Generate a secure password** or **Create a password** (12–128 characters), then share the displayed credentials privately. Passwords are not saved in Firestore or browser storage. Existing activated accounts keep their credentials; older unlinked records receive generated identities when portal access is created.

The server resolves the student's index number or staff ID and validates the password and account identity before returning the verified Firebase email for sign-in. These mappings and identity reservations are not publicly readable. Generated student identity fields are protected against direct profile edits. **Super Admin** and **Administrator** can open **Portal access → Reset student password**, choose a generated or custom replacement password, and revoke existing refresh tokens. Students contact the academy for recovery; they do not use email reset links for their generated addresses. Staff recovery uses **Forgot password** with their real email; staff access is managed in **Staff & Users**.

### Student registration gate

Students can submit their selected subjects after recorded payments reach **50% of net agreed fees** (total fees minus discount). For an odd-pesewa fee, the minimum payment rounds up to the next pesewa. The client checks eligibility and Firestore independently enforces the threshold from the authoritative student ledger. Students cannot record their own payments, edit fees, or change their official examination registration status.

Portal submission is recorded as **Submitted**. An academy officer reviews it and confirms the official WASSCE/NOV/DEC registration separately. These are not WAEC API registrations.

## Features

| Area | Included capabilities |
| --- | --- |
| **Administration** | Live dashboard totals, programme distribution, registration trends, recent activity, searchable student directory, filters, CSV exports, and PDF reports. |
| **Registration** | Six-step student registration, profiles, guardian details, exam references, class participation, and subject choices. |
| **Finance** | Partial and full payments with Firestore transactions, exact pesewa calculations, overpayment prevention, payment reversal audits, and a separate ledger for other income. |
| **Receipts** | Branded A5 receipts, historical balance snapshots, PDF download, print preview, WhatsApp/email message preparation, and separate delivery status. |
| **Programmes and classes** | Historical student fees, class capacity and enrolment, schedules, and attendance. |
| **Enquiries** | Public enquiries, follow-up notes, status updates, and conversion into student records. |
| **Public website** | Home, about, programmes, FAQ, enquiry, and contact pages with editable school contact details. |
| **Student portal** | Mobile-first navigation, timetable, fee progress, receipts, academics, profile, and payment-gated registration; desktop sidebar navigation is also available. |
| **Security and interface** | Server-enforced staff roles, immutable financial audit records, secure Admin SDK account provisioning, responsive card layouts, and visible input focus states. |

## Troubleshooting

- **The build reports missing Firebase settings:** copy `.env.example` to `.env.local` and fill in the required `VITE_FIREBASE_*` values from Firebase Console. Restart the development server after changing environment variables.
- **Firebase reports `permission-denied`:** confirm the app is using the intended Firebase project, deploy the Firestore rules and indexes, and verify the signed-in staff account is active and has the role required for the action. Deploy with `npx firebase deploy --only firestore --project enc-school-38ec6`.
- **Firestore rules tests will not start:** install Java 21 or newer, then run `npm.cmd run test:rules`.
- **Browser UI tests cannot connect:** start the development server with `npm.cmd run dev` in a separate terminal before running `npm.cmd run test:ui`.

## Tests and deployment

```powershell
npm.cmd test
npm.cmd run build
```

Firebase rule tests run separately through the Firestore emulator (Java 21+): `npm.cmd run test:rules`. Browser checks: `npm.cmd run test:ui` with the development server running. [Firebase hosting configuration](./firebase.json) includes SPA route rewrites. After reviewing the build, deploy with `npx firebase deploy --only hosting --project enc-school-38ec6`.

The project is not automatically deployed. Real login requires the Firebase setup above. Receipt sharing opens the user's email/WhatsApp app; attach the downloaded PDF and mark delivery only after sending. It does not silently send messages. Public enquiries use restricted create-only rules and a honeypot; configure Firebase App Check and operational abuse monitoring for public production use. Analytics is opt-in via `VITE_FIREBASE_ANALYTICS=true`.
