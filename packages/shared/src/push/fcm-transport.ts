// Android push via FCM direct, **sent only from the managed cloud tier**
// (the Firebase service account belongs to the operator and is never handed to a self-hosted
// box). Present only when `FCM_SERVICE_ACCOUNT_JSON` is set (`transports.ts`).
//
// A data-only message at high priority: the app renders it through the same JS path as
// UnifiedPush (notify-kit + i18n), so it dedups against the live channel and needs no native
// Android strings. A `notification` block would let Android draw it itself, outside that.
// HTTP goes through an injectable `send` (`fetch` by default), so the OAuth2 exchange and
// the request shape stay testable without network.
import { createSign } from 'node:crypto'

import { type DeviceChannel, type ServerConfig, serverConfig } from '@faufil/domain'

import type { DeliveryResult, NotificationPayload, NotificationTransport } from './transport'

const FCM_CHANNEL: DeviceChannel = 'fcm'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging'
// The assertion's lifetime, the longest Google accepts.
const ASSERTION_TTL_SECONDS = 3600
// Fetch a new access token this long before the current one expires.
const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000

export type FcmConfig = NonNullable<ServerConfig['fcm']>

export interface FcmResponse {
	status: number
	body: string
}
export interface FcmRequest {
	url: string
	headers: Record<string, string>
	body: string
}
// The transport's HTTP seam: one POST, to the token endpoint or to FCM. Injected for tests.
export type FcmSender = (request: FcmRequest) => Promise<FcmResponse>

function base64url(input: Buffer | string): string {
	return Buffer.from(input).toString('base64url')
}

// The RS256 JWT a service account trades for an access token (OAuth2 JWT bearer grant).
// Pure over `issuedAt` for testability.
export function createFcmAssertion(config: FcmConfig, issuedAt: number): string {
	const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
	const claims = base64url(
		JSON.stringify({
			iss: config.clientEmail,
			scope: FCM_SCOPE,
			aud: TOKEN_URL,
			iat: issuedAt,
			exp: issuedAt + ASSERTION_TTL_SECONDS,
		}),
	)
	const signingInput = `${header}.${claims}`
	const signature = createSign('RSA-SHA256').update(signingInput).sign(config.privateKey)
	return `${signingInput}.${base64url(signature)}`
}

export interface FcmMessage {
	message: {
		token: string
		data: { payload: string }
		android: { priority: 'HIGH'; collapse_key?: string }
	}
}

// The FCM v1 body. `data` values must be strings, hence the payload as one JSON string: the
// app hands it to the same parser as a UnifiedPush message.
export function buildFcmMessage(deviceToken: string, payload: NotificationPayload): FcmMessage {
	return {
		message: {
			token: deviceToken,
			data: { payload: JSON.stringify(payload) },
			android: {
				priority: 'HIGH',
				...(payload.collapseKey ? { collapse_key: payload.collapseKey } : {}),
			},
		},
	}
}

interface FcmErrorBody {
	error?: {
		details?: Array<{ errorCode?: string; fieldViolations?: Array<{ field?: string }> }>
	}
}

function parseJson(body: string): unknown {
	try {
		return JSON.parse(body)
	} catch {
		return null
	}
}

// 404 UNREGISTERED: the app was uninstalled or the token expired. 400 INVALID_ARGUMENT naming
// `message.token`: the token is malformed. Either way the address will never work again.
function isDeadToken(response: FcmResponse): boolean {
	if (response.status === 404) return true
	if (response.status !== 400) return false
	const details = (parseJson(response.body) as FcmErrorBody | null)?.error?.details ?? []
	return details.some((detail) =>
		detail.fieldViolations?.some((violation) => violation.field === 'message.token'),
	)
}

export function createFcmTransport(
	config: FcmConfig,
	options: { send?: FcmSender; now?: () => number } = {},
): NotificationTransport {
	const send = options.send ?? defaultFcmSender
	const now = options.now ?? Date.now
	const url = `https://fcm.googleapis.com/v1/projects/${config.projectId}/messages:send`
	let cached: { token: string; refreshAt: number } | null = null

	async function accessToken(): Promise<string> {
		const current = now()
		if (cached && cached.refreshAt > current) return cached.token
		const response = await send({
			url: TOKEN_URL,
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
				assertion: createFcmAssertion(config, Math.floor(current / 1000)),
			}).toString(),
		})
		const grant = parseJson(response.body) as { access_token?: string; expires_in?: number } | null
		if (response.status !== 200 || !grant?.access_token) {
			throw new Error(`FCM access token refused (${response.status})`)
		}
		const lifetimeMs = (grant.expires_in ?? ASSERTION_TTL_SECONDS) * 1000
		cached = {
			token: grant.access_token,
			refreshAt: current + lifetimeMs - TOKEN_REFRESH_MARGIN_MS,
		}
		return grant.access_token
	}

	return {
		channel: FCM_CHANNEL,
		async deliver(deviceToken: string, payload: NotificationPayload): Promise<DeliveryResult> {
			try {
				const response = await send({
					url,
					headers: {
						authorization: `Bearer ${await accessToken()}`,
						'content-type': 'application/json',
					},
					body: JSON.stringify(buildFcmMessage(deviceToken, payload)),
				})
				if (response.status === 200) return 'delivered'
				// A revoked or rotated key: the next delivery fetches a fresh token.
				if (response.status === 401) cached = null
				return isDeadToken(response) ? 'dead' : 'error'
			} catch {
				return 'error'
			}
		},
	}
}

async function defaultFcmSender(request: FcmRequest): Promise<FcmResponse> {
	const response = await fetch(request.url, {
		method: 'POST',
		headers: request.headers,
		body: request.body,
	})
	return { status: response.status, body: await response.text() }
}

// The managed-tier FCM config, or null (self-hosted: no FCM, Android goes through UnifiedPush).
export function fcmConfigFromEnv(env: NodeJS.ProcessEnv): FcmConfig | null {
	return serverConfig(env).fcm ?? null
}
