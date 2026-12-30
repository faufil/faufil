// The single declaration of every environment variable the server side reads
// (apps/api, packages/db, packages/shared, packages/realtime). One place to see a variable's
// name, type, default, whether it is mandatory and what it does; one place that validates
// them all at startup (`validateServerConfig`) so a typo or a malformed value stops the API
// with a list of the culprits instead of surfacing at first use.
//
// Readers call `serverConfig()` (or a narrower helper) instead of touching `process.env`.
// It re-parses the live environment on each call: parsing ~40 strings is negligible, and it
// keeps tests that set an env var before exercising a code path working unchanged.
//
// Existing variable names and defaults are unchanged (the k8s manifests and the compose file
// keep working). An empty string counts as unset, which is how a ConfigMap/`.env` line like
// `SMTP_USER=` has always behaved here.
import type { FcmServiceAccount } from './fcm-service-account'
import { parsePhoneMeasuresUsers } from './phone-measure-users'
import { SERVER_VARS, type VarSpec } from './server-config-vars'
import { parseMountpoints } from './server-metrics'

type Env = Record<string, string | undefined>

export { SERVER_VARS } from './server-config-vars'
export type { ServerVarName, VarSpec } from './server-config-vars'

export interface ServerConfig {
	nodeEnv: string | undefined
	port: number
	databaseUrl: string
	mqttUrl: string
	gitSha: string | undefined
	builtAt: string | undefined
	authSecret: string | undefined
	// Encrypts the secrets kept in the database. Unset: no beacon channel.
	dataEncryptionKey: string | undefined
	apiBaseUrl: string
	webOrigins: string[]
	mapStyleUrl: string | undefined
	authRateLimit: { enabled: boolean | undefined; windowSeconds: number; maxRequests: number }
	trustedProxyHops: number
	deploymentMode: 'self-hosted' | 'cloud'
	initialInstanceManagerEmail: string | undefined
	setupToken: string | undefined
	tracker: {
		warningSeconds: number
		silentSeconds: number
		lowBatteryPercent: number
		lookbackSeconds: number
	}
	phoneMeasuresUsers: '*' | string[]
	smtp: {
		host: string
		port: number
		from: string
		secure: boolean
		auth: { user: string; pass: string | undefined } | undefined
	}
	uploadsDir: string
	waitlistNotifyEmail: string | undefined
	feedback: { webhookUrl: string | undefined; notifyEmail: string | undefined }
	apns:
		| { keyP8: string; keyId: string; teamId: string; bundleId: string; production: boolean }
		| undefined
	fcm: FcmServiceAccount | undefined
	// Hosts a UnifiedPush address may point at even when private or over http.
	unifiedPushAllowedHosts: string[]
	ors: { baseUrl: string | undefined; coverageExtent: string | undefined }
	geocoder: { kind: 'photon'; baseUrl: string | undefined }
	tls: { keyPath: string | undefined; certPath: string | undefined }
	sentryDsn: string | undefined
	metrics: {
		nodeExporterUrl: string | undefined
		diskMountpoints: string[]
		networkCapacityMbps: number | undefined
		k8sNamespace: string | undefined
	}
}

export interface ServerConfigIssue {
	name: string
	message: string
}

export class ServerConfigError extends Error {
	constructor(readonly issues: ServerConfigIssue[]) {
		super(
			`Invalid server configuration (${issues.length} problem${issues.length === 1 ? '' : 's'}):\n${issues
				.map((i) => `  - ${i.name}: ${i.message}`)
				.join('\n')}`,
		)
		this.name = 'ServerConfigError'
	}
}

function present(value: string | undefined): string | undefined {
	return value === undefined || value.trim() === '' ? undefined : value
}

// Parse every declared variable. Returns the raw typed values by name plus the issues found.
function parseVars(env: Env): { values: Record<string, unknown>; issues: ServerConfigIssue[] } {
	const values: Record<string, unknown> = {}
	const issues: ServerConfigIssue[] = []
	const isProduction = present(env.NODE_ENV) === 'production'
	for (const spec of SERVER_VARS as readonly VarSpec[]) {
		const raw = present(env[spec.name])
		if (raw === undefined) {
			if (spec.required === 'always' || (spec.required === 'production' && isProduction)) {
				issues.push({ name: spec.name, message: 'is required but not set' })
			}
			values[spec.name] = spec.default
			continue
		}
		const parsed = spec.schema.safeParse(raw)
		if (parsed.success) {
			values[spec.name] = parsed.data
		} else {
			const reason = parsed.error.issues[0]?.message ?? 'invalid value'
			issues.push({
				name: spec.name,
				message: spec.secret ? `is invalid (${reason})` : `${reason} (got "${raw}")`,
			})
			values[spec.name] = spec.default
		}
	}
	return { values, issues }
}

function assemble(v: Record<string, unknown>): ServerConfig {
	const s = (name: string) => v[name] as string | undefined
	const apnsComplete =
		s('APNS_KEY_P8') && s('APNS_KEY_ID') && s('APNS_TEAM_ID') && s('APNS_BUNDLE_ID')
	return {
		nodeEnv: s('NODE_ENV'),
		port: v.PORT as number,
		databaseUrl: v.DATABASE_URL as string,
		mqttUrl: v.MQTT_URL as string,
		gitSha: s('GIT_SHA'),
		builtAt: s('BUILT_AT'),
		authSecret: s('BETTER_AUTH_SECRET'),
		dataEncryptionKey: s('DATA_ENCRYPTION_KEY'),
		apiBaseUrl: v.FAUFIL_API_BASE_URL as string,
		webOrigins: (v.FAUFIL_WEB_ORIGIN as string)
			.split(',')
			.map((o) => o.trim())
			.filter(Boolean),
		mapStyleUrl: s('FAUFIL_MAP_STYLE_URL'),
		authRateLimit: {
			enabled: v.AUTH_RATE_LIMIT_ENABLED as boolean | undefined,
			windowSeconds: v.AUTH_RATE_LIMIT_WINDOW_SECONDS as number,
			maxRequests: v.AUTH_RATE_LIMIT_MAX_REQUESTS as number,
		},
		trustedProxyHops: v.TRUSTED_PROXY_HOPS as number,
		deploymentMode: v.FAUFIL_DEPLOYMENT_MODE as ServerConfig['deploymentMode'],
		initialInstanceManagerEmail: s('FAUFIL_INITIAL_INSTANCE_MANAGER_EMAIL'),
		setupToken: s('FAUFIL_SETUP_TOKEN'),
		tracker: {
			warningSeconds: v.FAUFIL_TRACKER_STALE_WARNING_SECONDS as number,
			silentSeconds: v.FAUFIL_TRACKER_STALE_SILENT_SECONDS as number,
			lowBatteryPercent: v.FAUFIL_TRACKER_LOW_BATTERY_PERCENT as number,
			lookbackSeconds: v.FAUFIL_TRACKER_FRESHNESS_LOOKBACK_SECONDS as number,
		},
		phoneMeasuresUsers: parsePhoneMeasuresUsers(v.PHONE_MEASURES_USERS as string),
		smtp: {
			host: v.SMTP_HOST as string,
			port: v.SMTP_PORT as number,
			from: v.SMTP_FROM as string,
			secure: v.SMTP_SECURE as boolean,
			auth: s('SMTP_USER')
				? { user: s('SMTP_USER') as string, pass: s('SMTP_PASSWORD') }
				: undefined,
		},
		uploadsDir: v.UPLOADS_DIR as string,
		waitlistNotifyEmail: s('WAITLIST_NOTIFY_EMAIL'),
		feedback: { webhookUrl: s('FEEDBACK_WEBHOOK_URL'), notifyEmail: s('FEEDBACK_NOTIFY_EMAIL') },
		apns: apnsComplete
			? {
					keyP8: s('APNS_KEY_P8') as string,
					keyId: s('APNS_KEY_ID') as string,
					teamId: s('APNS_TEAM_ID') as string,
					bundleId: s('APNS_BUNDLE_ID') as string,
					production: v.APNS_PRODUCTION as boolean,
				}
			: undefined,
		fcm: v.FCM_SERVICE_ACCOUNT_JSON as FcmServiceAccount | undefined,
		unifiedPushAllowedHosts: (v.UNIFIEDPUSH_ALLOWED_HOSTS as string)
			.split(',')
			.map((host) => host.trim().toLowerCase())
			.filter(Boolean),
		ors: { baseUrl: s('ORS_BASE_URL'), coverageExtent: s('ORS_COVERAGE_EXTENT') },
		geocoder: { kind: v.GEOCODER_KIND as 'photon', baseUrl: s('GEOCODER_BASE_URL') },
		tls: { keyPath: s('API_TLS_KEY_PATH'), certPath: s('API_TLS_CERT_PATH') },
		sentryDsn: s('SENTRY_DSN'),
		metrics: {
			nodeExporterUrl: s('FAUFIL_NODE_EXPORTER_URL'),
			diskMountpoints: parseMountpoints(v.FAUFIL_METRICS_DISK_MOUNTPOINTS as string),
			networkCapacityMbps: v.FAUFIL_NETWORK_CAPACITY_MBPS as number | undefined,
			k8sNamespace: s('FAUFIL_K8S_NAMESPACE'),
		},
	}
}

// Cross-variable rules a per-variable schema can't express.
function crossChecks(c: ServerConfig, env: Env): ServerConfigIssue[] {
	const issues: ServerConfigIssue[] = []
	if (!c.tls.keyPath !== !c.tls.certPath) {
		issues.push({
			name: c.tls.keyPath ? 'API_TLS_CERT_PATH' : 'API_TLS_KEY_PATH',
			message: 'API_TLS_KEY_PATH and API_TLS_CERT_PATH must be set together',
		})
	}
	if (c.tracker.warningSeconds >= c.tracker.silentSeconds) {
		issues.push({
			name: 'FAUFIL_TRACKER_STALE_WARNING_SECONDS',
			message: 'must be lower than FAUFIL_TRACKER_STALE_SILENT_SECONDS',
		})
	}
	const apnsSet = ['APNS_KEY_P8', 'APNS_KEY_ID', 'APNS_TEAM_ID', 'APNS_BUNDLE_ID'].filter((n) =>
		present(env[n]),
	)
	if (apnsSet.length > 0 && apnsSet.length < 4) {
		issues.push({
			name: 'APNS_KEY_P8',
			message: 'APNS_KEY_P8, APNS_KEY_ID, APNS_TEAM_ID and APNS_BUNDLE_ID must be set together',
		})
	}
	return issues
}

// Read the typed configuration from `env` (default: the live process environment). Never
// throws on a bad variable: the offending one falls back to its default so a reader deep in
// a request path degrades like it always did. Startup is where bad config is rejected, via
// `validateServerConfig`.
export function serverConfig(env: Env = process.env): ServerConfig {
	return assemble(parseVars(env).values)
}

// Validate the whole environment, returning the typed config or throwing a
// `ServerConfigError` that lists every problem at once.
export function validateServerConfig(env: Env = process.env): ServerConfig {
	const { values, issues } = parseVars(env)
	const config = assemble(values)
	const all = [...issues, ...crossChecks(config, env)]
	if (all.length > 0) throw new ServerConfigError(all)
	return config
}

// Render `apps/api/.env.example` from the declarations above. `scripts/generate-env-example`
// writes it; a test fails when the committed file drifts.
export function renderEnvExample(): string {
	const lines: string[] = [
		'# Generated from packages/domain/src/server-config.ts. Do not edit by hand:',
		'# run `pnpm --filter @faufil/api env:generate` after changing a variable.',
		'# Commented lines are optional; their value shown is the default or an example.',
	]
	let group = ''
	for (const spec of SERVER_VARS as readonly VarSpec[]) {
		if (spec.group !== group) {
			group = spec.group
			lines.push('', `# --- ${group}`)
		}
		for (const line of wrap(spec.description, 92)) lines.push(`# ${line}`)
		const tags = envExampleTags(spec)
		if (tags.length > 0) lines.push(`# (${tags.join(', ')})`)
		const value = spec.example ?? ''
		lines.push(`${spec.commented ? '# ' : ''}${spec.name}=${value}`)
	}
	return `${lines.join('\n')}\n`
}

function envExampleTags(spec: VarSpec): string[] {
	const tags: string[] = []
	if (spec.required === 'always') tags.push('required')
	if (spec.required === 'production') tags.push('required in production')
	if (spec.default !== undefined && !spec.example) tags.push(`default: ${String(spec.default)}`)
	return tags
}

function wrap(text: string, width: number): string[] {
	const out: string[] = []
	let line = ''
	for (const word of text.split(/\s+/)) {
		if (line && line.length + word.length + 1 > width) {
			out.push(line)
			line = word
		} else {
			line = line ? `${line} ${word}` : word
		}
	}
	if (line) out.push(line)
	return out
}
