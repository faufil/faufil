// Environment of the API process the Playwright suite starts (playwright.config.ts).
// PORT drives where the API listens; FAUFIL_WEB_ORIGIN keeps Better Auth's trustedOrigins +
// the CORS allow-list in step with the (possibly overridden) web port, or auth requests
// from the app get rejected. FAUFIL_API_BASE_URL must track PORT too: the API bakes
// it into its own self-referential URLs — the base of magic-link/reset links in emails
// (auth.ts) and of uploaded-file URLs (uploads.ts) — which otherwise default to :3002 and
// break the moment the API listens elsewhere. The `start` script does not load
// .env, so this env is the only place it gets set.
// Plus a (dead) node-exporter address, so the "Serveur" tab reads as configured;
// the sampler's failed reads are logged and harmless, the spec seeds its own points.
export function apiEnv(port: string, apiUrl: string, webUrl: string): Record<string, string> {
	return {
		PORT: port,
		FAUFIL_API_BASE_URL: apiUrl,
		FAUFIL_WEB_ORIGIN: webUrl,
		FAUFIL_NODE_EXPORTER_URL: 'http://127.0.0.1:9',
	}
}
