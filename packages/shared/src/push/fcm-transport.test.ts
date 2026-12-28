import { generateKeyPairSync, verify } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'

import {
	type FcmConfig,
	type FcmSender,
	buildFcmMessage,
	createFcmAssertion,
	createFcmTransport,
} from './fcm-transport'
import type { NotificationPayload } from './transport'
import { activePushChannels, pushTransportsFromEnv } from './transports'

// A throwaway RSA key in PKCS8 PEM, the shape of a Google service-account `private_key`.
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
	modulusLength: 2048,
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' },
})

const config: FcmConfig = {
	projectId: 'faufil-test',
	clientEmail: 'push@faufil-test.iam.gserviceaccount.com',
	privateKey,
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

const SEND_URL = 'https://fcm.googleapis.com/v1/projects/faufil-test/messages:send'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'

function decodeSegment(segment: string): Record<string, unknown> {
	return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'))
}

// A fake Google: the token endpoint hands out numbered access tokens, the send endpoint
// answers with `sendResponse`.
function fakeGoogle(sendResponse: { status: number; body?: unknown } = { status: 200 }) {
	let issued = 0
	const send = vi.fn<FcmSender>(async (request) => {
		if (request.url === TOKEN_URL) {
			issued += 1
			return {
				status: 200,
				body: JSON.stringify({ access_token: `access-${issued}`, expires_in: 3600 }),
			}
		}
		return { status: sendResponse.status, body: JSON.stringify(sendResponse.body ?? {}) }
	})
	const sends = () => send.mock.calls.map(([request]) => request).filter((r) => r.url === SEND_URL)
	const tokenRequests = () =>
		send.mock.calls.map(([request]) => request).filter((r) => r.url === TOKEN_URL)
	return { send, sends, tokenRequests }
}

describe('createFcmAssertion', () => {
	it('signs an RS256 assertion for the FCM scope, verifiable with the public key', () => {
		const jwt = createFcmAssertion(config, 1_700_000_000)
		const [header, claims, signature] = jwt.split('.')
		expect(decodeSegment(header)).toEqual({ alg: 'RS256', typ: 'JWT' })
		expect(decodeSegment(claims)).toEqual({
			iss: config.clientEmail,
			scope: 'https://www.googleapis.com/auth/firebase.messaging',
			aud: TOKEN_URL,
			iat: 1_700_000_000,
			exp: 1_700_003_600,
		})
		const ok = verify(
			'RSA-SHA256',
			Buffer.from(`${header}.${claims}`),
			publicKey,
			Buffer.from(signature, 'base64url'),
		)
		expect(ok).toBe(true)
	})
})

describe('buildFcmMessage', () => {
	it('is a data-only message at high priority, carrying the payload as JSON', () => {
		const message = buildFcmMessage('device-token', payload)
		expect(message).toEqual({
			message: {
				token: 'device-token',
				data: { payload: JSON.stringify(payload) },
				android: { priority: 'HIGH' },
			},
		})
		// No `notification` block: the app renders, so it can dedup against the live channel.
		expect(message.message).not.toHaveProperty('notification')
	})

	it('passes the collapse key on to Android', () => {
		const message = buildFcmMessage('device-token', { ...payload, collapseKey: 'alert-a1' })
		expect(message.message.android).toEqual({ priority: 'HIGH', collapse_key: 'alert-a1' })
	})
})

describe('createFcmTransport', () => {
	it('sends the message with a bearer access token and reports delivered', async () => {
		const google = fakeGoogle()
		const transport = createFcmTransport(config, { send: google.send })

		expect(transport.channel).toBe('fcm')
		await expect(transport.deliver('device-token', payload)).resolves.toBe('delivered')

		const [request] = google.sends()
		expect(request.headers.authorization).toBe('Bearer access-1')
		expect(JSON.parse(request.body)).toEqual(buildFcmMessage('device-token', payload))
		const [tokenRequest] = google.tokenRequests()
		const form = new URLSearchParams(tokenRequest.body)
		expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer')
		expect(form.get('assertion')?.split('.')).toHaveLength(3)
	})

	it('reuses the access token until it is close to expiry', async () => {
		const google = fakeGoogle()
		let now = 1_700_000_000_000
		const transport = createFcmTransport(config, { send: google.send, now: () => now })

		await transport.deliver('a', payload)
		now += 30 * 60 * 1000
		await transport.deliver('b', payload)
		expect(google.tokenRequests()).toHaveLength(1)

		now += 30 * 60 * 1000
		await transport.deliver('c', payload)
		expect(google.tokenRequests()).toHaveLength(2)
		expect(google.sends()[2].headers.authorization).toBe('Bearer access-2')
	})

	it('reports dead for an unregistered token (404 UNREGISTERED)', async () => {
		const google = fakeGoogle({
			status: 404,
			body: { error: { code: 404, status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } },
		})
		const transport = createFcmTransport(config, { send: google.send })
		await expect(transport.deliver('gone', payload)).resolves.toBe('dead')
	})

	it('reports dead for a 400 INVALID_ARGUMENT on the token', async () => {
		const google = fakeGoogle({
			status: 400,
			body: {
				error: {
					code: 400,
					status: 'INVALID_ARGUMENT',
					details: [
						{ errorCode: 'INVALID_ARGUMENT' },
						{ fieldViolations: [{ field: 'message.token', description: 'Invalid token' }] },
					],
				},
			},
		})
		const transport = createFcmTransport(config, { send: google.send })
		await expect(transport.deliver('garbage', payload)).resolves.toBe('dead')
	})

	it('reports error for a 400 that is not about the token', async () => {
		const google = fakeGoogle({
			status: 400,
			body: { error: { code: 400, status: 'INVALID_ARGUMENT', details: [] } },
		})
		const transport = createFcmTransport(config, { send: google.send })
		await expect(transport.deliver('device-token', payload)).resolves.toBe('error')
	})

	it('reports error on a server failure, and drops the access token after a 401', async () => {
		const google = fakeGoogle({ status: 401 })
		const transport = createFcmTransport(config, { send: google.send })
		await expect(transport.deliver('a', payload)).resolves.toBe('error')
		await transport.deliver('b', payload)
		expect(google.tokenRequests()).toHaveLength(2)

		const failing = fakeGoogle({ status: 503 })
		const other = createFcmTransport(config, { send: failing.send })
		await expect(other.deliver('a', payload)).resolves.toBe('error')
	})

	it('reports error when the access token cannot be obtained', async () => {
		const send = vi.fn<FcmSender>(async () => ({ status: 400, body: '{"error":"invalid_grant"}' }))
		const transport = createFcmTransport(config, { send })
		await expect(transport.deliver('a', payload)).resolves.toBe('error')
		expect(send).toHaveBeenCalledTimes(1)
	})

	it('reports error when the network throws', async () => {
		const send = vi.fn<FcmSender>(async () => {
			throw new Error('offline')
		})
		const transport = createFcmTransport(config, { send })
		await expect(transport.deliver('a', payload)).resolves.toBe('error')
	})
})

// Managed tier only: no service-account key, no FCM transport and no `fcm` channel announced.
describe('FCM transport gating', () => {
	const fcmEnv = {
		FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({
			project_id: 'faufil-test',
			client_email: 'push@faufil-test.iam.gserviceaccount.com',
			private_key: 'pem',
		}),
	} as NodeJS.ProcessEnv

	it('adds the transport and announces fcm only with the service-account key', () => {
		expect(pushTransportsFromEnv(fcmEnv).map((t) => t.channel)).toContain('fcm')
		expect(activePushChannels(fcmEnv)).toContain('fcm')
		expect(activePushChannels({} as NodeJS.ProcessEnv)).not.toContain('fcm')
	})
})
