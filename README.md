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
