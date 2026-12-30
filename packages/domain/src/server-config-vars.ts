// Declarations of every server environment variable (see server-config.ts for
// how they are read and validated). One entry per variable: name, type, default, description.
import { z } from 'zod'

import { fcmServiceAccountJson } from './fcm-service-account'

export interface VarSpec {
	name: string
	// English description, rendered into `apps/api/.env.example`.
	description: string
	// Section heading in the generated `.env.example`.
	group: string
	// Shape of the value once present. Absent/empty values never reach it.
	schema: z.ZodTypeAny
	// Value used when the variable is absent. Omit for "no default" (stays `undefined`).
	default?: unknown
	// Always mandatory, or mandatory only when NODE_ENV=production.
	required?: 'always' | 'production'
	// Line written (uncommented) in `.env.example`; also its documented example value.
	example?: string
	// Commented out in `.env.example` (optional knob) rather than active.
	commented?: boolean
	// A secret never gets echoed back in an error message.
	secret?: boolean
}

const bool = z.enum(['true', 'false']).transform((v) => v === 'true')
const positiveInt = z.coerce.number().int().positive()
const positiveNumber = z.coerce.number().positive()
const port = z.coerce.number().int().min(1).max(65535)
const nonEmpty = z.string().min(1)
const urlString = z.string().refine(
	(v) => {
		try {
			new URL(v)
			return true
		} catch {
			return false
		}
	},
	{ message: 'must be a valid URL' },
)
const emailLike = z.string().regex(/^[^\s@]+@[^\s@]+$/, 'must be an email address')
const bbox = z.string().refine((v) => {
	const parts = v.split(',').map((p) => Number(p.trim()))
	return parts.length === 4 && parts.every(Number.isFinite)
}, 'must be "west,south,east,north"')

export const SERVER_VARS = [
	// --- Core
	{
		name: 'NODE_ENV',
		group: 'Core',
		description:
			'Runtime mode. "production" turns on the strict defaults (rate limiting, required secrets).',
		schema: nonEmpty,
		commented: true,
		example: 'development',
	},
	{
		name: 'PORT',
		group: 'Core',
		description: 'TCP port the API listens on.',
		schema: port,
		default: 3002,
		commented: true,
		example: '3002',
	},
	{
		name: 'DATABASE_URL',
		group: 'Core',
		description: 'PostgreSQL connection string (PostGIS + TimescaleDB).',
		schema: nonEmpty,
		default: 'postgres://navis:navis@localhost:5432/navis',
		example: 'postgres://navis:navis@localhost:5432/navis',
	},
	{
		name: 'MQTT_URL',
		group: 'Core',
		description: 'MQTT broker the realtime ingestion subscribes to.',
		schema: nonEmpty,
		default: 'mqtt://localhost:1883',
		example: 'mqtt://localhost:1883',
	},
	{
		name: 'GIT_SHA',
		group: 'Core',
		description:
			'Build commit, reported by the version endpoint and tagged on error reports. Set by the image build.',
		schema: z.string(),
		commented: true,
	},
	{
		name: 'BUILT_AT',
		group: 'Core',
		description: 'Build timestamp, reported by the version endpoint. Set by the image build.',
		schema: z.string(),
		commented: true,
	},
	// --- Auth and URLs
	{
		name: 'BETTER_AUTH_SECRET',
		group: 'Auth and URLs',
		description: 'Signing secret for sessions. Mandatory in production; use a long random value.',
		schema: nonEmpty,
		required: 'production',
		example: 'dev-secret-change-me',
		secret: true,
	},
	{
		name: 'DATA_ENCRYPTION_KEY',
		group: 'Auth and URLs',
		description:
			"32 random bytes in base64 (`openssl rand -base64 32`) that encrypt the secrets stored in the database, such as the key of an Operation's beacon channel. Unset, the instance offers no beacon channel. Changing it makes the stored secrets unreadable.",
		schema: z.string().regex(/^[A-Za-z0-9+/]{43}=$/, 'must be 32 bytes in base64'),
		secret: true,
		commented: true,
		example: 'replace-with-openssl-rand-base64-32',
	},
	{
		name: 'FAUFIL_API_BASE_URL',
		group: 'Auth and URLs',
		description: 'Public URL of this API. Its protocol decides whether session cookies are Secure.',
		schema: urlString,
		default: 'http://localhost:3002',
		example: 'http://localhost:3002',
	},
	{
		name: 'FAUFIL_WEB_ORIGIN',
		group: 'Auth and URLs',
		description:
			'Comma-separated allow-list of web origins (CORS and trusted origins). The first entry is the Coordination app origin used in links sent to users.',
		schema: nonEmpty,
		default: 'http://localhost:5173',
		example: 'http://localhost:5173',
	},
	{
		name: 'FAUFIL_MAP_STYLE_URL',
		group: 'Auth and URLs',
		description:
			'Basemap style URL of this instance, announced to the Field app by GET /instance-config. Same variable the Coordination app container reads. Unset: the app uses the public default.',
		schema: urlString,
		commented: true,
		example: 'https://tiles.example.org/styles/basic/style.json',
	},
	{
		name: 'AUTH_RATE_LIMIT_ENABLED',
		group: 'Auth and URLs',
		description:
			'Rate limiting on login, password-reset and magic-link requests. Unset defers to Better Auth (enabled only when NODE_ENV=production). "true"/"false" forces it.',
		schema: bool,
		commented: true,
		example: 'true',
	},
	{
		name: 'AUTH_RATE_LIMIT_WINDOW_SECONDS',
		group: 'Auth and URLs',
		description: 'Rate-limit window in seconds.',
		schema: positiveInt,
		default: 60,
		commented: true,
		example: '60',
	},
	{
		name: 'AUTH_RATE_LIMIT_MAX_REQUESTS',
		group: 'Auth and URLs',
		description: 'Requests allowed per IP within the window before a 429.',
		schema: positiveInt,
		default: 5,
		commented: true,
		example: '5',
	},
	{
		name: 'TRUSTED_PROXY_HOPS',
		group: 'Auth and URLs',
		description:
			'Reverse proxies in front of the API that append to X-Forwarded-For (Traefik or Caddy: 1). The per-IP rate limits read the address that many entries from the right; 0 ignores the header and uses the socket address.',
		schema: z.coerce.number().int().min(0),
		default: 1,
		commented: true,
		example: '1',
	},
	{
		name: 'FAUFIL_DEPLOYMENT_MODE',
		group: 'Auth and URLs',
		description:
			'"self-hosted" keeps the first-run /setup wizard until the first account exists; "cloud" is invite-only (Faufil-managed instance).',
		schema: z.enum(['self-hosted', 'cloud']),
		default: 'self-hosted',
		commented: true,
		example: 'self-hosted',
	},
	{
		name: 'FAUFIL_INITIAL_INSTANCE_MANAGER_EMAIL',
		group: 'Auth and URLs',
		description:
			'At startup, if no Instance Manager exists yet and this email matches an existing account, that account is promoted. Never creates an account. Leave empty to skip.',
		schema: emailLike,
		commented: true,
		example: 'admin@example.org',
	},
	{
		name: 'FAUFIL_SETUP_TOKEN',
		group: 'Auth and URLs',
		description:
			'Self-hosted only: the token the first-run /setup wizard asks for. Leave empty and the API prints a random one in its log at startup while no account exists. Set it when several API replicas run.',
		schema: z.string().min(16, 'must be at least 16 characters'),
		secret: true,
		commented: true,
		example: 'a-long-random-string',
	},
	// --- Field supervision
	{
		name: 'FAUFIL_TRACKER_STALE_WARNING_SECONDS',
		group: 'Field supervision',
		description: 'A Tracker is "attention" after this many seconds without a frame.',
		schema: positiveNumber,
		default: 60,
		commented: true,
		example: '60',
	},
	{
		name: 'FAUFIL_TRACKER_STALE_SILENT_SECONDS',
		group: 'Field supervision',
		description: 'A Tracker is "silent" after this many seconds without a frame.',
		schema: positiveNumber,
		default: 300,
		commented: true,
		example: '300',
	},
	{
		name: 'FAUFIL_TRACKER_LOW_BATTERY_PERCENT',
		group: 'Field supervision',
		description: 'A device below this battery percentage reads as low battery.',
		schema: positiveNumber,
		default: 20,
		commented: true,
		example: '20',
	},
	{
		name: 'FAUFIL_TRACKER_FRESHNESS_LOOKBACK_SECONDS',
		group: 'Field supervision',
		description:
			'How far back the cross-Operation Tracker freshness query looks. Keep it well above the silent threshold.',
		schema: positiveNumber,
		default: 86400,
		commented: true,
		example: '86400',
	},
	{
		name: 'PHONE_MEASURES_USERS',
		group: 'Field supervision',
		description:
			'Who gets Phone Measures: empty = nobody, a comma-separated list of user ids, or * for everyone.',
		schema: z.string(),
		default: '',
		commented: true,
		example: 'user-id-1,user-id-2',
	},
	// --- Email
	{
		name: 'SMTP_HOST',
		group: 'Email (SMTP)',
		description:
			'SMTP relay for magic-link and password-reset email. The default targets the maildev container.',
		schema: nonEmpty,
		default: 'localhost',
		example: 'localhost',
	},
	{
		name: 'SMTP_PORT',
		group: 'Email (SMTP)',
		description: 'SMTP port.',
		schema: port,
		default: 1025,
		example: '1025',
	},
	{
		name: 'SMTP_FROM',
		group: 'Email (SMTP)',
		description: 'Sender address.',
		schema: nonEmpty,
		default: 'Faufil <no-reply@faufil.local>',
		example: 'Faufil <no-reply@faufil.local>',
	},
	{
		name: 'SMTP_USER',
		group: 'Email (SMTP)',
		description: 'SMTP login. Leave unset for an unauthenticated relay.',
		schema: nonEmpty,
		commented: true,
	},
	{
		name: 'SMTP_PASSWORD',
		group: 'Email (SMTP)',
		description: 'SMTP password (used with SMTP_USER).',
		schema: z.string(),
		commented: true,
		secret: true,
	},
	{
		name: 'SMTP_SECURE',
		group: 'Email (SMTP)',
		description: 'Use TLS from the first byte (port 465 style). Anything but "true" means false.',
		schema: z.string().transform((v) => v === 'true'),
		default: false,
		commented: true,
		example: 'false',
	},
	// --- Storage
	{
		name: 'UPLOADS_DIR',
		group: 'Storage',
		description: 'Directory for uploaded avatars and logos (resized, EXIF-stripped).',
		schema: nonEmpty,
		default: './data/uploads',
		example: './data/uploads',
	},
	// --- Notifications
	{
		name: 'WAITLIST_NOTIFY_EMAIL',
		group: 'Notifications',
		description:
			'Where to send an admin notification for each new website waitlist signup. Unset skips it.',
		schema: emailLike,
		commented: true,
		example: 'hello@example.org',
	},
	{
		name: 'FEEDBACK_NOTIFY_EMAIL',
		group: 'Notifications',
		description:
			'Operator email pinged on each tester feedback. Ignored when FEEDBACK_WEBHOOK_URL is set.',
		schema: emailLike,
		commented: true,
		example: 'ops@example.org',
	},
	{
		name: 'FEEDBACK_WEBHOOK_URL',
		group: 'Notifications',
		description:
			'Discord/Slack webhook pinged on each tester feedback. Wins over FEEDBACK_NOTIFY_EMAIL.',
		schema: urlString,
		commented: true,
		secret: true,
	},
	{
		name: 'UNIFIEDPUSH_ALLOWED_HOSTS',
		group: 'Android push (UnifiedPush)',
		description:
			'Comma-separated hosts that may receive Android push even when private or over http (a self-hosted ntfy). Empty: public https only.',
		schema: z.string(),
		default: '',
		commented: true,
		example: 'ntfy,192.168.1.10',
	},
	{
		name: 'APNS_KEY_P8',
		group: 'iOS push (managed tier only)',
		description:
			'APNs provider auth key (PEM). All five APNS_* values are needed to enable the iOS transport.',
		schema: nonEmpty,
		commented: true,
		secret: true,
	},
	{
		name: 'APNS_KEY_ID',
		group: 'iOS push (managed tier only)',
		description: 'APNs key id.',
		schema: nonEmpty,
		commented: true,
	},
	{
		name: 'APNS_TEAM_ID',
		group: 'iOS push (managed tier only)',
		description: 'Apple developer team id.',
		schema: nonEmpty,
		commented: true,
	},
	{
		name: 'APNS_BUNDLE_ID',
		group: 'iOS push (managed tier only)',
		description: 'App bundle id, sent as the apns-topic header.',
		schema: nonEmpty,
		commented: true,
	},
	{
		name: 'APNS_PRODUCTION',
		group: 'iOS push (managed tier only)',
		description: '"true" targets api.push.apple.com, anything else the sandbox.',
		schema: z.string().transform((v) => v === 'true'),
		default: false,
		commented: true,
		example: 'false',
	},
	{
		name: 'FCM_SERVICE_ACCOUNT_JSON',
		group: 'Android push (managed tier only)',
		description:
			'Firebase service-account key (the whole JSON file) allowed to send FCM messages. Enables the Android FCM transport. Never set on a self-hosted instance.',
		schema: fcmServiceAccountJson,
		commented: true,
		secret: true,
	},
	// --- Routing and geocoding
	{
		name: 'ORS_BASE_URL',
		group: 'Routing and geocoding',
		description:
			'Self-hosted openrouteservice, including the /ors path. Unset makes every route computation answer "unavailable".',
		schema: urlString,
		commented: true,
		example: 'http://localhost:8082/ors',
	},
	{
		name: 'ORS_COVERAGE_EXTENT',
		group: 'Routing and geocoding',
		description:
			'Extent the ORS instance can route within, "west,south,east,north". Unset degrades to "unavailable".',
		schema: bbox,
		commented: true,
		example: '-5.5,41,10,51.5',
	},
	{
		name: 'GEOCODER_KIND',
		group: 'Routing and geocoding',
		description: 'Geocoding backend. Only "photon" exists today.',
		schema: z.enum(['photon']),
		default: 'photon',
		commented: true,
		example: 'photon',
	},
	{
		name: 'GEOCODER_BASE_URL',
		group: 'Routing and geocoding',
		description: 'Base URL of the geocoder. Unset disables address search.',
		schema: urlString,
		commented: true,
		example: 'http://localhost:2322',
	},
	// --- TLS
	{
		name: 'API_TLS_KEY_PATH',
		group: 'Local HTTPS/HTTP2',
		description:
			'Private key for local-dev HTTPS/HTTP2 (mkcert). Set together with API_TLS_CERT_PATH, then switch FAUFIL_API_BASE_URL to https.',
		schema: nonEmpty,
		commented: true,
		example: './certs/localhost-key.pem',
	},
	{
		name: 'API_TLS_CERT_PATH',
		group: 'Local HTTPS/HTTP2',
		description: 'Certificate for local-dev HTTPS/HTTP2. Set together with API_TLS_KEY_PATH.',
		schema: nonEmpty,
		commented: true,
		example: './certs/localhost.pem',
	},
	// --- Server metrics
	{
		name: 'FAUFIL_NODE_EXPORTER_URL',
		group: 'Server metrics',
		description:
			'Base URL of the node-exporter that exposes the machine running Faufil (never reachable from the internet). The API reads its /metrics once a minute for the Server tab of the instance administration. Unset disables the collection.',
		schema: urlString,
		commented: true,
		example: 'http://node-exporter:9100',
	},
	{
		name: 'FAUFIL_METRICS_DISK_MOUNTPOINTS',
		group: 'Server metrics',
		description: 'Comma-separated mount points whose disk usage is tracked.',
		schema: nonEmpty,
		default: '/',
		commented: true,
		example: '/,/var/lib/postgresql',
	},
	{
		name: 'FAUFIL_NETWORK_CAPACITY_MBPS',
		group: 'Server metrics',
		description:
			'Capacity of the network line in megabits per second. Set it to show the network usage as a percentage; unset, only the throughput is shown.',
		schema: positiveNumber,
		commented: true,
		example: '1000',
	},
	{
		name: 'FAUFIL_K8S_NAMESPACE',
		group: 'Server metrics',
		description:
			'Kubernetes namespace whose services (memory, CPU, restarts) the Server tab reads from metrics-server with the pod ServiceAccount. Set by the k3s manifests only; unset (docker-compose) the Services lines say they are not available.',
		schema: nonEmpty,
		commented: true,
		example: 'navis',
	},
	// --- Monitoring
	{
		name: 'SENTRY_DSN',
		group: 'Monitoring',
		description:
			'Sentry DSN for backend error monitoring. Unset means nothing is sent to any third party.',
		schema: urlString,
		commented: true,
		secret: true,
	},
] as const satisfies readonly VarSpec[]

export type ServerVarName = (typeof SERVER_VARS)[number]['name']
