import { generateKeyPairSync, verify } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'

import {
	type ApnsConfig,
	type ApnsSender,
	apnsConfigFromEnv,
	buildApnsBody,
	buildApnsHeaders,
	createApnsJwt,
	createApnsTransport,
} from './apns-transport'
import type { NotificationPayload } from './transport'

// A throwaway EC P-256 key in PKCS8 PEM — the same shape as an Apple `.p8` auth key.
const { privateKey, publicKey } = generateKeyPairSync('ec', {
	namedCurve: 'P-256',
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' },
})

const config: ApnsConfig = {
	keyP8: privateKey,
	keyId: 'KEY123',
	teamId: 'TEAM123',
	bundleId: 'com.navisfield',
	production: false,
}

const payload: NotificationPayload = {
	code: 'ASSIGNMENT_CHANGED',
	operationId: 'op-1',
	logEntryId: 'log-1',
	level: '2',
	target: 'Me',
	renderMode: 'alert',
	family: 'information',
}

function decodeSegment(segment: string): Record<string, unknown> {
	return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'))
}

describe('createApnsJwt', () => {
	it('produces a verifiable ES256 JWT with the APNs header + claims', () => {
		const jwt = createApnsJwt(config, 1_700_000_000)
		const [header, claims, signature] = jwt.split('.')
		expect(decodeSegment(header)).toEqual({ alg: 'ES256', kid: 'KEY123' })
		expect(decodeSegment(claims)).toEqual({ iss: 'TEAM123', iat: 1_700_000_000 })
		// The signature verifies against the public key (raw R||S / P1363, as APNs requires).
		const ok = verify(
			'SHA256',
			Buffer.from(`${header}.${claims}`),
			{ key: publicKey, dsaEncoding: 'ieee-p1363' },
			Buffer.from(signature, 'base64url'),
		)
		expect(ok).toBe(true)
	})
})

describe('buildApnsBody', () => {
	it('is signal-minimal with an OS-localized categorical alert (no nominative data)', () => {
		const body = buildApnsBody(payload)
		expect(Object.keys(body).sort()).toEqual([
			'aps',
			'code',
			'family',
			'level',
			'logEntryId',
			'operationId',
			'renderMode',
			'target',
		])
		expect(body.aps).toEqual({
			alert: { 'title-loc-key': 'push.assignment.title', 'loc-key': 'push.assignment.body' },
			'content-available': 1,
			'interruption-level': 'passive',
		})
	})

	it('maps each whitelisted code to its loc-key stem, generic otherwise', () => {
		const locKey = (code: string) =>
			(buildApnsBody({ ...payload, code }).aps as { alert: Record<string, string> }).alert[
				'loc-key'
			]
		expect(locKey('ASSET_TEAM_CHANGED')).toBe('push.team.body')
		expect(locKey('WHATEVER')).toBe('push.generic.body')
	})

	// A taking in charge replaces the SOS on a closed iPhone too, and rings once.
	it('folds on the display key and keeps the event key for the app', () => {
		const ack: NotificationPayload = {
			...payload,
			code: 'ALERT_ACKNOWLEDGED',
			collapseKey: 'alert-a1-acknowledged',
			displayKey: 'alert-a1',
			alertId: 'a1',
			alertCause: 'sos',
		}
		expect(buildApnsHeaders(ack, 'topic', 'jwt')['apns-collapse-id']).toBe('alert-a1')
		expect(buildApnsHeaders(payload, 'topic', 'jwt')).not.toHaveProperty('apns-collapse-id')
		expect(buildApnsBody(ack)).toMatchObject({
			collapseKey: 'alert-a1-acknowledged',
			displayKey: 'alert-a1',
			alertId: 'a1',
			alertCause: 'sos',
			aps: { alert: { 'title-loc-key': 'push.sosAcknowledged.title' } },
		})
	})

	// iOS shows the buttons of the category the push names.
	it('names the buttons of an open Alerte, a Message and a destination, none for an Information', () => {
		const categoryOf = (p: NotificationPayload) =>
			(buildApnsBody(p).aps as { category?: string }).category
		expect(categoryOf({ ...payload, code: 'ALERT_RAISED', level: '5', family: 'sos' })).toBe(
			'alert',
		)
		expect(categoryOf({ ...payload, code: 'MESSAGE_SENT', family: 'message' })).toBe('message')
		expect(categoryOf({ ...payload, code: 'POI_ASSIGNMENT_CREATED', family: 'destination' })).toBe(
			'destination',
		)
		expect(categoryOf(payload)).toBeUndefined()
		expect(categoryOf({ ...payload, code: 'ALERT_ACKNOWLEDGED' })).toBeUndefined()
	})

	// The passage to the next point plays its own short note.
	it('plays the next point sound for a destination given on leaving a point', () => {
		const next: NotificationPayload = {
			...payload,
			code: 'POI_ASSIGNMENT_CREATED',
			family: 'destination',
			autoAdvance: true,
		}
		expect(buildApnsBody(next)).toMatchObject({
			autoAdvance: true,
			aps: { sound: 'faufil_next_point.wav', 'interruption-level': 'active' },
		})
	})
})

describe('createApnsTransport.deliver', () => {
	it('POSTs to the sandbox device endpoint with the APNs headers', async () => {
		const captured: Array<{ url: string; headers: Record<string, string>; body: string }> = []
		const sender: ApnsSender = async (request) => {
			captured.push(request)
			return { status: 200 }
		}
		const transport = createApnsTransport(config, { send: sender, now: () => 1_700_000_000_000 })
		const result = await transport.deliver('device-token-abc', payload)

		expect(result).toBe('delivered')
		expect(transport.channel).toBe('apns')
		expect(captured[0].url).toBe('https://api.sandbox.push.apple.com/3/device/device-token-abc')
		expect(captured[0].headers['apns-topic']).toBe('com.navisfield')
		expect(captured[0].headers['apns-push-type']).toBe('alert')
		expect(captured[0].headers.authorization).toMatch(/^bearer .+\..+\..+$/)
	})

	it('uses the production host when configured', async () => {
		const captured: string[] = []
		const sender: ApnsSender = async (request) => {
			captured.push(request.url)
			return { status: 200 }
		}
		const transport = createApnsTransport(
			{ ...config, production: true },
			{ send: sender, now: () => 1 },
		)
		await transport.deliver('t', payload)
		expect(captured[0]).toContain('https://api.push.apple.com/')
	})

	it('maps 410 Unregistered to dead (prune), 200 to delivered, others/throws to error', async () => {
		const mk = (status: number) =>
			createApnsTransport(config, { send: async () => ({ status }), now: () => 1 })
		expect(await mk(200).deliver('t', payload)).toBe('delivered')
		expect(await mk(410).deliver('t', payload)).toBe('dead')
		expect(await mk(500).deliver('t', payload)).toBe('error')
		const throwing = createApnsTransport(config, {
			send: async () => {
				throw new Error('h2 down')
			},
			now: () => 1,
		})
		expect(await throwing.deliver('t', payload)).toBe('error')
	})

	it('caches the provider JWT within its TTL (one signing per burst)', async () => {
		const signSpy = vi.fn()
		const sender: ApnsSender = async (request) => {
			signSpy(request.headers.authorization)
			return { status: 200 }
		}
		const transport = createApnsTransport(config, { send: sender, now: () => 1_000 })
		await transport.deliver('a', payload)
		await transport.deliver('b', payload)
		expect(signSpy.mock.calls[0][0]).toBe(signSpy.mock.calls[1][0]) // same bearer reused
	})
})

describe('apnsConfigFromEnv', () => {
	it('returns null config unless every field is present', () => {
		expect(
			apnsConfigFromEnv({ APNS_KEY_P8: 'x', APNS_KEY_ID: 'y' } as NodeJS.ProcessEnv),
		).toBeNull()
	})
})
