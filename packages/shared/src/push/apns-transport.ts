// iOS push via APNs direct, **sent only from the managed cloud tier** (the
// `.p8` key never lives on a self-hosted box). A second provider behind the
// `NotificationTransport` seam, present only with the APNs config (`transports.ts`).
// APNs mandates HTTP/2, which `fetch` doesn't speak: the request goes through an injectable
// `send` (node:http2 by default), keeping JWT signing and request shaping unit-testable.
import { createSign } from 'node:crypto'

import { type DeviceChannel, notificationCategoryOf, serverConfig } from '@faufil/domain'

import { locKeyStemFor, locKeyStemOf } from './apns-loc-keys'
import { defaultApnsSender } from './apns-sender'
import { apnsSound } from './apns-sound'
import type { DeliveryResult, NotificationPayload, NotificationTransport } from './transport'

const APNS_CHANNEL: DeviceChannel = 'apns'

export interface ApnsConfig {
	// The `.p8` provider auth key (PEM). Managed tier only — never shipped to self-hosted.
	keyP8: string
	keyId: string
	teamId: string
	// The app bundle id → the `apns-topic` header.
	bundleId: string
	// api.push.apple.com (prod) vs api.sandbox.push.apple.com.
	production: boolean
}

export interface ApnsResponse {
	status: number
	// The `reason` of an error answer (`{"reason":"BadDeviceToken"}`), when there is one.
	reason?: string
}
// The transport's HTTP seam — a single POST to APNs. Injected for tests.
export type ApnsSender = (request: {
	url: string
	headers: Record<string, string>
	body: string
}) => Promise<ApnsResponse>

function base64url(input: Buffer | string): string {
	return Buffer.from(input)
		.toString('base64')
		.replace(/=/g, '')
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
}

// ES256-sign an APNs provider JWT. `dsaEncoding: 'ieee-p1363'` makes node emit the raw
// 64-byte R||S signature JOSE wants (not DER). Pure over `issuedAt` for testability.
export function createApnsJwt(config: ApnsConfig, issuedAt: number): string {
	const header = base64url(JSON.stringify({ alg: 'ES256', kid: config.keyId }))
	const payload = base64url(JSON.stringify({ iss: config.teamId, iat: issuedAt }))
	const signingInput = `${header}.${payload}`
	const signature = createSign('SHA256')
		.update(signingInput)
		.sign({ key: config.keyP8, dsaEncoding: 'ieee-p1363' })
	return `${signingInput}.${base64url(signature)}`
}

function categoryOf(payload: NotificationPayload): { category?: string } {
	const category = notificationCategoryOf(payload)
	return category ? { category } : {}
}

// The APNs JSON body: a localized `aps.alert` (loc-keys) plus the same signal-minimal fields
// the UnifiedPush payload carries, so the app routes and dedups identically.
// `stem` defaults to the newest texts; `deliver` picks the ones the device's build has.
export function buildApnsBody(
	payload: NotificationPayload,
	stem = locKeyStemOf(payload),
): Record<string, unknown> {
	return {
		aps: {
			alert: { 'title-loc-key': `push.${stem}.title`, 'loc-key': `push.${stem}.body` },
			'content-available': 1,
			...apnsSound(payload),
			// The buttons, registered by the app under this name. An older build has none of them.
			...categoryOf(payload),
		},
		code: payload.code,
		operationId: payload.operationId,
		logEntryId: payload.logEntryId,
		level: payload.level,
		target: payload.target,
		renderMode: payload.renderMode,
		family: payload.family,
		...(payload.collapseKey ? { collapseKey: payload.collapseKey } : {}),
		...(payload.displayKey ? { displayKey: payload.displayKey } : {}),
		...(payload.alertId ? { alertId: payload.alertId } : {}),
		...(payload.alertCause ? { alertCause: payload.alertCause } : {}),
		...(payload.dispatchId ? { dispatchId: payload.dispatchId } : {}),
		...(payload.autoAdvance ? { autoAdvance: true } : {}),
	}
}

// `apns-collapse-id` folds an arrival push into the one already shown for it. The
// display key when there is one, so a taking in charge replaces the SOS on a closed app too.
export function buildApnsHeaders(
	payload: NotificationPayload,
	topic: string,
	token: string,
): Record<string, string> {
	const collapseId = payload.displayKey ?? payload.collapseKey
	return {
		authorization: `bearer ${token}`,
		'apns-topic': topic,
		'apns-push-type': 'alert',
		'apns-priority': '10',
		...(collapseId ? { 'apns-collapse-id': collapseId } : {}),
	}
}

// Regenerate the provider JWT well within APNs' 1h reuse window.
const JWT_TTL_MS = 50 * 60 * 1000

export function createApnsTransport(
	config: ApnsConfig,
	options: { send?: ApnsSender; now?: () => number } = {},
): NotificationTransport {
	const send = options.send ?? defaultApnsSender
	const now = options.now ?? Date.now
	const host = config.production ? 'api.push.apple.com' : 'api.sandbox.push.apple.com'
	let cached: { jwt: string; expiresAt: number } | null = null

	function providerToken(): string {
		const current = now()
		if (cached && cached.expiresAt > current) return cached.jwt
		const jwt = createApnsJwt(config, Math.floor(current / 1000))
		cached = { jwt, expiresAt: current + JWT_TTL_MS }
		return jwt
	}

	return {
		channel: APNS_CHANNEL,
		async deliver(deviceToken, payload, device): Promise<DeliveryResult> {
			const stem = locKeyStemFor(payload, device?.appVersion ?? null)
			try {
				const response = await send({
					url: `https://${host}/3/device/${deviceToken}`,
					headers: buildApnsHeaders(payload, config.bundleId, providerToken()),
					body: JSON.stringify(buildApnsBody(payload, stem)),
				})
				// 410 Unregistered or 400 BadDeviceToken (a renewed or wrong-environment
				// token): this token will never deliver again; prune it.
				if (response.status === 410 || response.reason === 'BadDeviceToken') return 'dead'
				return response.status === 200 ? 'delivered' : 'error'
			} catch {
				return 'error'
			}
		},
	}
}

// The managed-tier APNs config, or null (self-hosted: iOS devices are skipped).
export function apnsConfigFromEnv(env: NodeJS.ProcessEnv): ApnsConfig | null {
	return serverConfig(env).apns ?? null
}
