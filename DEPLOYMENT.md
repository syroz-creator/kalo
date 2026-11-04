# Running Kalo

Meal estimates use the owner's server-side OpenAI key by default. Testers enable
meal processing once; they never enter or receive that key. A personal Gemini
key remains optional in Settings > Meal estimates > Personal Gemini key.

## Local Development

1. Run `npm ci`.
2. Add `OPENAI_API_KEY` to the private `.env` file. See `.env.example` for settings.
   Never put shared keys in `VITE_` variables, source code or bundled assets.
3. Run `npm run dev` and open http://localhost:3000.
4. Open the meal camera or describe a meal. Review and enable meal processing.
   Estimates are for adults aged 18 and over; manual logging remains available.
5. Run `npm run lint`, `npm test` and `npm run build` before deploying.

If another server uses port 3000, run `PORT=3005 npm run dev`. Camera and records
can be used without enabling uploads. Removing shared consent in Settings stops
shared estimates; it does not remove logged meals. Personal Gemini keys stay on
the device and take precedence when saved. Remove a personal key to switch back
to shared estimates. API keys and consent are excluded from backups.

## Hosting on Render

- Service type: Node Web Service, one instance.
- Build: `npm ci --include=dev && npm run build`.
- Start: `npm start`.
- Health: `/api/health` returns `{ "status": "ok" }`.
- Add `OPENAI_API_KEY` privately in the service's Environment settings, then
  redeploy. A local `.env` is deliberately never pushed to GitHub.
- `OPENAI_MEAL_MODEL` defaults to `gpt-4.1-mini` (image input and structured JSON).
- The server accepts meal requests only, fixes the model and output schema,
  limits inputs and output tokens, cancels timed-out requests, and allows at
  most two simultaneous provider calls. Provider errors never reveal secrets.
- Native apps use the hosted server from `src/services/serverConnection.ts`.
  Web apps use their own origin. Native CORS is allowed; unrelated web origins
  are rejected. This is a public beta endpoint, not authenticated user access.
- Render's nearest proxy is trusted only when `RENDER=true`. Other deployments
  must configure their trusted proxy correctly before relying on IP limits.

### Testing Allowance

Defaults are **100 total provider attempts** and **10 per network/IP per UTC day**.
`SCAN_TOTAL_LIMIT` and `SCAN_DAILY_IP_LIMIT` can adjust these limits; zero disables
shared attempts. Failed, cancelled and repeated scans also consume an attempt;
there are no automatic paid retries. People on the same network share a daily
limit. This is an allowance for testing, not an exact dollar spending cap.

The server writes only counters and daily hashed network identifiers to
`SCAN_USAGE_FILE` (default `.kalo-beta/scan-usage.json`). It does not save meal
photos, descriptions, results, keys or raw IP addresses in that ledger. Invalid
or unwritable ledgers stop shared scans rather than bypassing limits.

**Render's default filesystem is ephemeral.** To retain the total allowance
across deployments and instance replacements, mount a persistent disk and set
`SCAN_USAGE_FILE` to a path on that disk, for example
`/var/data/kalo/scan-usage.json`. Without persistent storage, a fresh filesystem
starts a fresh allowance. Use one instance; multiple instances need a shared
transactional counter before wider distribution. After reviewing usage, raise
the total limit deliberately to extend a test. Do not delete the ledger to
restart the app. Monitor OpenAI usage separately from these request counters.

### Contact Delivery

Set `RESEND_API_KEY`, `CONTACT_FROM_EMAIL` and `CONTACT_TO_EMAIL` privately if
contact delivery is needed. Never use `VITE_` variables for these credentials.

## Data and Privacy

Only the selected meal photo or description, portion notes and output language
go through Kalo to OpenAI for shared estimates. The Responses API uses
`store: false`; review OpenAI's applicable data handling terms. Personal Gemini
estimates go directly from the device to Google with the saved personal key.
Neither path uploads history, a full profile or body progress photos.

Records and progress photos stay on the device. Back up before deleting app or
browser storage; deployments do not synchronize local records between devices.
Keep exported backups private. Review `public/privacy.html` before distribution.
