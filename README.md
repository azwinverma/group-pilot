# GroupPilot

GroupPilot is a browser-local community marketing demo. It simulates Facebook account connection, synchronization of 55 fictional communities, and per-community publishing and approval. It requires no account, credentials, API keys, or backend.

## Run locally

Use Node.js 20.19+ or 22.12+.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

The lint script checks source formatting. The typecheck script runs strict TypeScript checks. For the Chrome smoke test, keep the production preview running and set `GP_CHROME` to an installed Chromium or Chrome executable.

```sh
GP_CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:browser
```

Set `GP_URL` if testing a different preview origin.

## Deploy to Vercel

1. Push this project to a Git repository and import it in the Vercel dashboard.
2. Set Root Directory to the directory containing `package.json` and `vercel.json`.
3. Use the Vite preset, `npm run build`, and `dist`. These settings are declared in `vercel.json`.
4. Click **Deploy**. Copy the deployment URL and test a refresh on `/app/automation` after creating a workspace.

For an already authenticated Vercel CLI, run `npx vercel --prod` from this directory. The SPA rewrite serves nested routes. No environment variables are required.

## Presentation sequence

1. Open the landing page and select **Try Live Demo**. Finish onboarding or select **Skip** for the sample identity.
2. Open **Connected Accounts** and connect the demo provider. Browse the synchronized communities and inspect a promotion rule.
3. Create a campaign. Add your own image, use **Select recommended**, then choose **Retryable failure** and **Publish directly**.
4. Start the campaign and watch target status and timeline updates in **Automation Center**. Retry failures and export the resulting report.
5. Open **Analytics** or schedule a follow-up from **Calendar**. For a workspace with sample campaign activity, choose **Load sample workspace** in **Settings**.

## Source layout

- `src/data.ts` defines the versioned Dexie schema, fictional provider, workspace defaults, and audience scoring.
- `src/engine.ts` owns transactional campaign creation, scheduling, queue processing, retries, and reports' source records.
- `src/main.tsx` contains routing, landing, onboarding, and the workspace shell.
- `src/workspace.tsx`, `src/campaigns.tsx`, and `src/tools.tsx` contain the reactive workspace screens.
- `src/ui.tsx` and `src/style.css` provide shared controls and theme tokens.
- `tests/` contains the IndexedDB integration test and Chrome workflow smoke test.

## Demo limits

Publishing, approval, membership, and activity data are simulated. Pilot AI generates content locally using rules and templates. The scheduler and queue advance while the app is open and resume from browser records after reopening. Browser data is scoped to the deployed origin and device. In Settings, export a workspace before resetting it or moving it to another origin.

## Browser Automation

Open **Browser Automation** from the workspace sidebar. Choose **Sandbox** or **Live handoff**, import URLs from text, CSV, or JSON, enter a description, and attach up to eight images. Start immediately or choose a future time. Saved destinations support favorites, categories, tags, notes, rules, and keyword-based recommendations. The dashboard displays the actual actions, receipts, and errors for each target. Use **Open moderation receipt** to approve a test post to see the dashboard verify approval automatically. **Check approval** can recheck an earlier receipt.

GroupPilot executes browser actions only in its own same-origin sandbox. The sandbox uses a fictional identity and contains one publishing community, one moderated community, and one rejection case. Sandbox posts and receipts are local test data. A Facebook group URL opens a manual handoff. Publish there using your signed-in Facebook account; a manually recorded outcome remains user-reported.

### Build and verify locally

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run preview -- --host localhost --port 5188
```

In another terminal:

```sh
GROUPPILOT_APPROVED_ORIGIN=http://localhost:5188 npm run build:companion
npx playwright-core install chromium
npm run test:automation
```

The test runs the shared sandbox adapter through Playwright and independently exercises the dashboard's in-tab driver, including real file attachment, submission, receipt verification, and moderation. It also loads the companion and verifies the localhost handshake. Screenshots are written to `artifacts/browser-automation/`. Set `GP_CHROMIUM` to use an existing Chromium binary. Use `GP_AUTOMATION_ORIGIN` if you pick a different preview origin.

### Deploy on Vercel and connect Chrome

1. Deploy the branch using the Vite preset, `npm run build`, and the `dist` output directory. Vercel rewrites the app routes while serving `/sandbox.html` as a separate page.
2. Build the companion using the exact stable origin of your deployment, for example `GROUPPILOT_APPROVED_ORIGIN=https://your-deployment.vercel.app npm run build:companion`. The app itself requires no environment variables.
3. Enable Developer mode in `chrome://extensions` and select **Load unpacked** → `dist-companion/`.
4. Copy the extension ID into **Browser Automation** and click **Connect companion**. The extension's toolbar popup displays the configured origin and opens GroupPilot.

The companion accepts only a versioned capability request from the approved top-level origin. It requests no host permissions and has no external API for navigation, script injection, authentication access, or form submission.

### Persistence and recovery

IndexedDB schema v4 adds browser draft autosave to the existing browser destination, campaign, and target tables. Existing workspace records are retained. Web Locks allow one browser queue runner per origin. The web app must remain open for processing; reopening it resumes running campaigns. A sandbox request ID is persisted before execution and reused after interruption, so a successful submission can be verified again without creating a second test post. Stopping a campaign cancels unfinished targets and cannot undo a test post already accepted by the sandbox.

The sandbox stores test posts and receipts in a separate same-origin IndexedDB database. Browser campaign reports include target records and receipts. Workspace backups include destination records, campaigns, attachments, and execution history. Restored active work opens paused. Restored sandbox receipts are historical, and interrupted sandbox targets are cancelled during import because their original test database may be unavailable. Existing v1 workspace backups remain supported.

### Hybrid architecture and release scope

- `src/browser-automation/model.ts` defines destination policy, states, and transitions. `catalog.ts` handles URL imports and local keyword relevance.
- `src/browser-automation/queue.ts` persists campaigns, transitions, immutable attachment copies, and schedule timestamps. Its adapter accepts a driver interface.
- `sandbox.html` and `src/browser-automation/sandbox.ts` run the controlled sandbox. `tests/automation-e2e.mjs` is the optional Node/Playwright runner against that sandbox.
- `companion/` has the Manifest V3 worker and popup. `scripts/build-companion.mjs` binds the distribution to an exact origin.
- `src/data.ts` retains the versioned Dexie persistence. `src/workspace.tsx` and the automation center query local execution records separately from the legacy demo.

A live demo can show the Chrome handshake, importing a real Facebook group URL, preparing content, and opening the selected group for a user-controlled post. Switch to Sandbox to demonstrate automated submission, moderation, and traceable receipts. Scheduled jobs run while GroupPilot is open and become eligible after reopening.

Automated Facebook Groups publishing is unavailable under Meta's current Groups API policy. Facebook Login uses Meta’s JavaScript SDK to verify the public account profile when configured. Facebook Page publishing is a separate integration that requires additional permissions and secure token handling. This implementation keeps the existing Vite repository layout.

Before a public release, deploy to your stable Vercel domain, rebuild the companion for that exact origin, verify the production handshake, and test each supported browser and the deployment's CSP headers. Keep simulated, user-reported, and independently verified outcomes labelled separately in product and release material.

### Enable live Facebook Login

1. In Meta for Developers, create or open a Meta app with the Facebook Login use case and enable login with the JavaScript SDK.
2. Allow your deployed app’s HTTPS origin in the app's website and JavaScript SDK settings. While your Meta app is in development mode, test with a Facebook account assigned a role on the app.
3. Set the public environment variable `VITE_FACEBOOK_APP_ID` in the Vercel project, then redeploy. Optionally set `VITE_FACEBOOK_GRAPH_VERSION` to a supported version for your Meta application. Never set a Meta App Secret in a `VITE_` variable.
4. Open **Connected Accounts** and select **Connect Facebook account**. GroupPilot shows the name only after Meta confirms authorization and returns a matching profile.
5. Choose **Add Facebook group** to save a group URL. The group immediately becomes available in **Live handoff**. Facebook Login confirms identity, and group membership and posting permission are checked in Facebook during handoff.

GroupPilot keeps the verified profile in memory for the current app session. The SDK performs the authentication. GroupPilot stores group URLs locally and does not persist Meta access tokens in its workspace database.

### Full-page Facebook sign-in

To use a redirect in place of the JavaScript SDK pop-up, add the rotated Meta App Secret as `FACEBOOK_APP_SECRET` and a separate random value as `FACEBOOK_SESSION_SECRET` to the Vercel project's Production environment. Generate the signing value locally with `openssl rand -hex 32`. Enable **Client OAuth Login** and **Web OAuth Login** in Meta and register this exact **Valid OAuth Redirect URI**:

`https://group-pilot-al.vercel.app/api/facebook?action=callback`

The default login origin is `https://group-pilot-al.vercel.app`. Set `FACEBOOK_LOGIN_ORIGIN` to the exact HTTPS origin for another deployment. Redeploy after setting the environment variables. The **Continue to Facebook** button appears when the server confirms configuration. The function exchanges the authorization code for a token, checks the public profile, and returns a short-lived signed session cookie. The tokens stay within that server request.

For a real Facebook group, **Prepare and open Facebook** copies the description, requests one download for the image or attachment ZIP, and opens the exact group in a new tab. Paste the description, attach the images, and publish in Facebook. Individual copy and download buttons remain available if the browser blocks a permission.

For a batch, filter the destination list and choose **Select visible destinations**. In the execution card select **Prepare next Facebook group**. GroupPilot moves through the ready destinations and reuses the first download for later groups. Each target keeps its own user-reported outcome. Companion 1.2.0 opens the live or sandbox workspace from the toolbar.

## Extension-first workflow

Go to `/extension` on your deployment to download the unpacked Chrome package. The toolbar and side panel save one local quick draft and a reminder. **Open draft in GroupPilot** transfers only that draft through a five-minute, one-use ticket. The dashboard asks before replacing an existing draft. Add media and schedule campaigns in the dashboard after transfer.

A production web build packages the extension for `https://group-pilot-al.vercel.app`. Set `GROUPPILOT_APPROVED_ORIGIN` at build time for a different production origin.

To test the transfer against a local production preview:

```sh
npm run build
GROUPPILOT_APPROVED_ORIGIN=http://localhost:5188 npm run build:companion
npm run preview -- --host localhost --port 5188
```

Run `npm run test:extension-first` in another terminal. See [implementation status](docs/IMPLEMENTATION-STATUS.md) for scope, integration boundaries and release tasks.

Use **Create → Share Post** to prepare an existing Facebook post, reel, or video for selected groups. Paste the original URL, add an optional introduction, and launch or schedule a handoff. The campaign preserves the source URL and keeps its own execution history.
