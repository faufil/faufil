// Point d'entrée du backend Hono (choisi plutôt que Fastify : support natif Better
// Auth, adapter tRPC officiel). Monte Better Auth sur /api/auth/* et le routeur tRPC
// (queries/mutations, et les subscriptions temps réel) sur /trpc/*.
//
// Temps réel — `httpSubscriptionLink` (SSE) remplace `wsLink` pour l'App
// PC : les subscriptions tRPC passent par ce même montage /trpc/*, pas par un canal
// WebSocket séparé — `fetchRequestHandler` (utilisé par @hono/trpc-server) gère
// nativement la réponse SSE en tRPC v11 dès qu'un routeur déclare une subscription et
// que le client la demande via `httpSubscriptionLink` (canal générique unique
// `realtime.subscribe` ; premier domaine migré : Position).
// Pas de WebSocket sur ce serveur : App
// Terrain n'y transite pas non plus (tRPC uniquement, pas
// de client MQTT natif). Le pont MQTT→event bus (`packages/shared/src/realtime.ts`)
// s'auto-démarre à l'import de `@faufil/shared`, rien à monter explicitement ici.
//
// Reste non fourni nativement par SSE (connu, pas encore construit) : la
// resynchronisation après coupure (rejouer les événements manqués depuis un
// `Last-Event-ID` donné, contre l'Historique persisté).

import { createSecureServer } from 'node:http2'
import { auth } from '@faufil/db'
import { serverConfig, validateServerConfig } from '@faufil/domain'
import {
	appRouter,
	setBackgroundFailureReporter,
	startNotificationDispatcher,
} from '@faufil/shared'
import { serve } from '@hono/node-server'
import { trpcServer } from '@hono/trpc-server'
import { Hono } from 'hono'

import { announceSetupToken } from './announce-setup-token'
import { auditFailedApiKeyCall } from './api-key-audit'
import { guardAuthRoutes } from './auth-open-routes'
import { bootstrapInstanceManager } from './bootstrap-instance-manager'
import { createContext } from './context'
import { stripHttp1OnlyHeaders } from './http2-headers'
import { instanceConfig } from './instance-config'
import { joinAccount } from './join-account'
import { backfillLayerImageSizes } from './layer-image-sizes'
import { layerImages, startLayerImageCleanup } from './layer-images'
import { layerImport, layerImportService } from './layer-import'
import { mapStyles } from './map-styles'
import { mcp } from './mcp'
import { startMessageAttachmentCleanup } from './message-attachment-cleanup'
import { messageAttachments } from './message-attachments'
import { initMonitoring, installHonoMonitoring, trpcOnError } from './monitoring'
import { myData } from './my-data/routes'
import { countTrpcServerError, isTrpcServerFault, requestMetrics } from './navis-metrics-collector'
import { operationExport } from './operation-export/routes'
import { operationPublicLinkExchange } from './operation-public-link-exchange'
import { orgInvite } from './org-invite'
import { positionSync } from './position-sync'
import { startProfileImageCleanup } from './profile-image-cleanup'
import { apiCors, publicApi } from './public-api'
import { startServerMetricsSampler } from './server-metrics-sampler'
import { startServerWatchLoop } from './server-watch-loop'
import { loadTlsCredentials } from './tls'
import { uploads } from './uploads'
import { waitlist } from './waitlist'

// Sentry le plus tôt possible, avec les échecs des travaux en arrière-plan.
// Sans `SENTRY_DSN`, c'est un no-op total (dev, tests, self-hébergé par défaut).
// Reject a missing or malformed environment variable now, with the full list of
// culprits, rather than at first use. Throws a `ServerConfigError` that stops the process.
validateServerConfig()

setBackgroundFailureReporter(initMonitoring())

// Comma-separated allow-list: faufil.app (App PC, credentialed) and faufil.org
// (the standalone navis-website repo's waitlist form, no credentials needed but still
// cross-origin). Same variable and same split as `trustedOrigins` on the Better Auth
// instance (@faufil/db/src/auth.ts) — the two must stay in phase.
const WEB_ORIGINS = serverConfig().webOrigins

const app = new Hono()

// Capture des exceptions des routes Hono non-tRPC (uploads, waitlist, auth...).
// Posé avant les routes ; no-op si Sentry n'est pas initialisé. Les erreurs tRPC, elles,
// passent par `onError` sur le montage /trpc/* (elles ne remontent jamais jusqu'à Hono).
installHonoMonitoring(app)

// Sans ce filtre, le premier appel `httpBatchStreamLink` de l'App PC tue le
// process quand l'API sert en HTTP/2 : voir http2-headers.ts, qui porte le raisonnement.
app.use(stripHttp1OnlyHeaders())

// Requests, 5xx and latency per minute for the Server tab; drained once a minute by the
// sampler (server-metrics-sampler.ts). Bounded memory, no dependency.
app.use('*', requestMetrics())

app.use('*', apiCors(WEB_ORIGINS)) // `/v1` is open to any site, without cookies.

// GIT_SHA/BUILT_AT are set once per deploy.yml run (build-and-push job) and passed
// through as k8s env vars (infra/k8s/api.yaml, envsubst) — 'dev'/'unknown' are the
// local/no-CI fallback, never seen in a deployed environment. package.json's own
// "version" field is deliberately not the source of truth here (stays "0.0.0" — see
// package.json's own comment).
app.get('/health', (c) =>
	c.json({
		status: 'ok',
		sha: serverConfig().gitSha ?? 'dev',
		builtAt: serverConfig().builtAt ?? 'unknown',
	}),
)

app.route('/instance-config', instanceConfig)
app.route('/map-styles', mapStyles) // Copie du style vectoriel Plan IGN, publique

// Close the public self-serve signup hole. Better Auth's
// `emailAndPassword` exposes `POST /api/auth/sign-up/email`, which was reachable
// anonymously on the shared cloud instance (no UI, but the endpoint was live).
// There is no self-serve signup in either tier: the self-hosted `/setup` wizard,
// the cloud provisioning CLI, and every invitation/shell-account create their user
// row server-side. Blocking the one HTTP route here (before the catch-all) — rather
// than Better Auth's `disableSignUp` — keeps the server-side `auth.api.signUpEmail`
// available to those guarded flows and the integration-test fixtures. Registered
// ahead of the `/api/auth/*` delegate so it wins the match.
app.post('/api/auth/sign-up/email', (c) => c.json({ error: 'SIGNUP_DISABLED' }, 403))

// Instance API keys are created, listed and revoked only through the Instance
// Manager tRPC router (`instanceApiKey.*`). The plugin's own HTTP routes would let any
// signed-in User mint a key for themselves, so the whole prefix is closed, ahead of the
// catch-all below.
app.all('/api/auth/api-key/*', (c) => c.json({ error: 'API_KEY_ROUTES_DISABLED' }, 403))

app.use('/api/auth/*', guardAuthRoutes) // Allowlist for Applications.
app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw))

app.route('/api/uploads', uploads)
app.route('/api/message-attachments', messageAttachments)
app.route('/api/layer-import', layerImport) // Vector sources (GDAL).
app.route('/api/layer-images', layerImages) // Images calées.
app.route('/api/operation-export', operationExport) // An Operation's data as a zip.
app.route('/api/my-data', myData) // The signed-in person's own data as a zip.
app.route('/api/waitlist', waitlist)
app.route('/api/join-account', joinAccount)
app.route('/api/org-invite', orgInvite)
// pre-authentication exchange for a public demo-Operation link.
app.route('/api/operation-public-link', operationPublicLinkExchange)
// SDK de localisation ; `/api/v1` figé (URL persistée sur les appareils).
app.route('/api/v1/position', positionSync)
app.route('/mcp', mcp) // Agents, authentifiés par leur clé
app.route('/v1', publicApi) // Applications, with their own token.

app.use(
	'/trpc/*',
	// `onError` remonte à Sentry les seules fautes serveur (INTERNAL_SERVER_ERROR),
	// jamais les erreurs client attendues, et sans joindre l'entrée de la procédure.
	trpcServer({
		router: appRouter,
		createContext,
		onError: (opts) => {
			// A server fault, whatever HTTP status the batch or stream ends up with.
			if (isTrpcServerFault(opts.error.code)) countTrpcServerError()
			// The register must never lose a failed key call, but an audit write
			// failure must not turn into a second error on the response either.
			void auditFailedApiKeyCall({
				ctx: opts.ctx,
				path: opts.path,
				errorCode: opts.error.code,
			}).catch((error: unknown) => console.error('[audit] api key failure not recorded', error))
			trpcOnError(opts)
		},
	}),
)

if (require.main === module) {
	// Amorce le premier Instance Manager si l'instance n'en a aucun —
	// fire-and-forget : ne doit pas retarder l'ouverture du port, et une erreur de
	// bootstrap ne doit pas empêcher l'API de démarrer.
	void bootstrapInstanceManager().catch((error) => {
		console.error('[bootstrap] échec du bootstrap Instance Manager', error)
	})
	// The token the first-run /setup wizard asks for, while no account exists.
	void announceSetupToken().catch((error) => {
		console.error('[setup] jeton de configuration non affiché', error)
	})

	// Subscribe the push dispatcher to the in-process realtime bus. Must run
	// in this process (where the mutations emit), like realtime.ts's MQTT→bus bridge. Any
	// dispatch failure is caught inside; it never blocks a mutation (best-effort delivery).
	startNotificationDispatcher()

	startServerMetricsSampler() // Minute sampling for the "Serveur" tab.
	startServerWatchLoop() // What the server must notice by itself.
	startMessageAttachmentCleanup() // Removed Message files leave the disk.
	startLayerImageCleanup() // An Image calée whose row is gone leaves the disk.
	startProfileImageCleanup() // Avatars and logos nobody names leave the disk.
	void backfillLayerImageSizes() // Images placed before their size was stored.

	// A Calque lié left `running` by a restart will never finish: mark it failed.
	void layerImportService.recover().catch((error) => {
		console.error('[layer-import] recover failed', error)
	})

	const port = serverConfig().port
	const tls = loadTlsCredentials()

	// HTTP/2 requires TLS (browsers never negotiate h2c), opt-in via a
	// locally-trusted mkcert certificate; falls back to plain HTTP/1.1 when absent, the
	// unchanged default. allowHTTP1 keeps non-h2 clients (curl, tooling) working too.
	if (tls) {
		serve({
			fetch: app.fetch,
			port,
			createServer: createSecureServer,
			serverOptions: { ...tls, allowHTTP1: true },
		})
	} else {
		serve({ fetch: app.fetch, port })
	}
}

export { app }
