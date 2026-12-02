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

Open **Browser Automation** from the workspace sidebar. Import destination URLs or select **Add sandbox communities**, enter a description, attach an optional image, then select **Start browser campaign**. The dashboard displays the actual actions, receipts, and errors for each target. Use **Open moderation receipt** to approve a test post to see the dashboard verify approval automatically. **Check approval** can recheck an earlier receipt.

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
4. Copy the extension ID into **Browser Automation** and click **Connect companion**. The extension's toolbar action opens the configured GroupPilot deployment.

The companion accepts only a versioned capability request from the approved top-level origin. It requests no host permissions and has no external API for navigation, script injection, authentication access, or form submission.

### Persistence and recovery

IndexedDB schema v3 adds browser destinations, campaigns, and targets. Existing workspace records are retained. Web Locks allow one browser queue runner per origin. The web app must remain open for processing; reopening it resumes running campaigns. A sandbox request ID is persisted before execution and reused after interruption, so a successful submission can be verified again without creating a second test post. Stopping a campaign cancels unfinished targets and cannot undo a test post already accepted by the sandbox.

The sandbox stores test posts and receipts in a separate same-origin IndexedDB database. Browser campaign reports include target records and receipts. The existing workspace backup covers the original demo data; export browser execution reports separately.
