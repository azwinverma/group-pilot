# GroupPilot extension-first release status

## Working scope

- Chrome quick draft in the toolbar and side panel. Fields autosave locally. Reminders mark the toolbar badge due when Chrome is available.
- User-initiated transfer to the Vercel workspace. A short-lived one-use ticket scopes access to the selected draft and the approved web origin. The dashboard prompts before replacing its current draft.
- Vercel-hosted campaign dashboard. The web origin owns destinations, campaign drafts, attachments, runs, results, analytics, and backups.
- Existing Facebook group URL import, text and image preparation, scheduling, per-group handoff, and user-reported publication.
- Controlled sandbox with real browser interaction and verifiable submission and moderation receipts.
- Public installation page and downloadable unpacked Manifest V3 package.
- Dedicated Share Post workspace for existing Facebook posts, reels and videos, with optional introduction, group selection, scheduling, and per-group handoff records.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. The Chromium tests cover popup and side panel draft persistence, alarms, first-use onboarding and transfer, extension packaging, and the existing sandbox and live handoff workflows.

## Remaining scope

- Photos currently attach in the dashboard. Video file ingestion remains open.
- The current build retains the existing Vite and npm layout. WXT, pnpm workspaces, and Vitest migration remain open.
- The public install page distributes an unpacked ZIP. Chrome Web Store submission, privacy disclosures and promotional package review remain open.
- Live Facebook Groups use user-controlled handoff. A signed-in browser or Chrome extension does not grant Facebook Groups API publishing permissions. The sandbox verifies automated submissions separately.
- The companion alarm is a reminder for the local draft. Scheduled dashboard campaigns advance while the web dashboard is open, with recovery on reopening.

## Release steps

1. Run the checks and Chromium suites on a clean profile.
2. Deploy to the stable Vercel site. The web build generates the companion ZIP for that origin.
3. Install the unpacked artifact and verify the popup, side panel, approved-origin handshake, and draft handoff from the target domain.
4. Before publishing to the Chrome Web Store, complete the data-use disclosures, verify permissions and review the store artwork and support materials.
