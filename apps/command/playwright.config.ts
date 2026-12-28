import { defineConfig, devices } from '@playwright/test'

import { apiEnv } from './e2e/api-env'

// Ports are overridable so the suite can run alongside a local dev server already
// holding 3002/5173 (and so CI can pick its own): `E2E_API_PORT` / `E2E_WEB_PORT`, both
// defaulting to the standard dev ports. The app reads the API URL from `VITE_API_URL`, so
// the two stay in step when overridden.
const API_PORT = process.env.E2E_API_PORT ?? '3002'
const WEB_PORT = process.env.E2E_WEB_PORT ?? '5173'
const API_URL = `http://localhost:${API_PORT}`
const WEB_URL = `http://localhost:${WEB_PORT}`
const FRAME_TIMING = /phone-replay-fluidity\.spec\.ts/
// CI runs the `frame-timing` project in a second `playwright test` of its own; this
// suffix keeps that run from overwriting the first run's reports and traces.
const RUN_SUFFIX = process.env.E2E_RUN_NAME ? `-${process.env.E2E_RUN_NAME}` : ''

export default defineConfig({
	testDir: './e2e',
	fullyParallel: true,
	// In CI, also an HTML report (kept with the traces) and a JSON one, which
	// scripts/e2e-summary.mjs turns into the job summary.
	reporter: process.env.CI
		? [
				['list'],
				['html', { open: 'never', outputFolder: `playwright-report${RUN_SUFFIX}` }],
				['json', { outputFile: `e2e-results${RUN_SUFFIX}.json` }],
			]
		: 'list',
	outputDir: `test-results${RUN_SUFFIX}`,
	// The default 30s test timeout wraps the WHOLE test, including any explicit,
	// longer `{ timeout }` passed to a single `expect(...)` call inside it (e.g.
	// `clickCreatePoiButton`'s wait in test-helpers.ts): a 45s inner wait still gets cut
	// off at 30s by this outer clock, so raising the inner wait alone did nothing — this
	// is the actual knob. 60s gives that wait real room (a passing run's slowest spec
	// today is ~28s) without hiding a genuine hang: these are correctness assertions, not
	// a retry loop, so a truly broken interaction still fails, just later.
	// Twice that in CI: on a shared `navis-ci` runner, rendering the map without a
	// GPU makes the same specs about 2.5 times slower than on a laptop.
	timeout: process.env.CI ? 120_000 : 60_000,
	use: {
		baseURL: WEB_URL,
		// The specs assert French copy; without this the browser follows the host's locale.
		locale: 'fr-FR',
		// A red test leaves what it saw: a screenshot, and in CI the trace too.
		screenshot: 'only-on-failure',
		trace: process.env.CI ? 'retain-on-failure' : 'off',
	},
	// Start BOTH servers the suite needs, so `pnpm --filter @faufil/command test:e2e`
	// runs from a clean checkout with only Docker + a migrated Postgres as the documented
	// prerequisite (see README.md). `reuseExistingServer` keeps a dev instance you already
	// have running from being restarted. Postgres itself comes from docker-compose — the
	// config deliberately does not try to start the container.
	webServer: [
		{
			// The API (apps/api) — the app's auth/tRPC backend, and what the provisioning
			// CLI in test-helpers writes into. Plain HTTP/1.1 by default (TLS is opt-in);
			// `/health` returns 200 once it's listening.
			command: 'pnpm --filter @faufil/api start',
			url: `${API_URL}/health`,
			reuseExistingServer: !process.env.CI,
			// See e2e/api-env.ts for what each variable is for.
			env: apiEnv(API_PORT, API_URL, WEB_URL),
			// Cold `tsx` start + DB connect + notification dispatcher — give it room.
			timeout: 120_000,
		},
		{
			command: `vite --port ${WEB_PORT}`,
			url: WEB_URL,
			reuseExistingServer: !process.env.CI,
			// Point the app at the (possibly overridden) API port.
			env: { VITE_API_URL: API_URL },
		},
	],
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] },
			testIgnore: FRAME_TIMING,
		},
		// Frame timings are measured alone: next to three other map pages, the shared
		// runner measured 133 and 200 ms for a 25 ms page. CI runs this project in its own step,
		// after `chromium`, failed or not. Not a `teardown` of `chromium`: Playwright ignores the
		// file and `--grep` filters for a teardown, so every focused run would measure it too.
		{
			name: 'frame-timing',
			use: { ...devices['Desktop Chrome'] },
			testMatch: FRAME_TIMING,
		},
	],
})
