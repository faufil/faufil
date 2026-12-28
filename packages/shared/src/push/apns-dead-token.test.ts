import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { apnsReason } from './apns-sender'
import { type ApnsResponse, createApnsTransport } from './apns-transport'
import type { NotificationPayload } from './transport'

// A renewed iPhone token is registered as a new row; the old one must go at the first
// send. APNs answers 410 Unregistered for it, or 400 BadDeviceToken (also the answer for a
// token from the other environment, a Debug build against production). Both prune it.
const { privateKey } = generateKeyPairSync('ec', {
	namedCurve: 'P-256',
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' },
})

const payload: NotificationPayload = {
	code: 'ASSIGNMENT_CHANGED',
	operationId: 'op-1',
	logEntryId: 'log-1',
	level: '2',
	target: 'Me',
	renderMode: 'alert',
	family: 'information',
}

function transportAnswering(response: ApnsResponse) {
	return createApnsTransport(
		{ keyP8: privateKey, keyId: 'K', teamId: 'T', bundleId: 'com.navisfield', production: true },
		{ send: async () => response },
	)
}

describe('APNs dead token', () => {
	it.each([
		[{ status: 410, reason: 'Unregistered' }, 'dead'],
		[{ status: 400, reason: 'BadDeviceToken' }, 'dead'],
		[{ status: 400, reason: 'BadCollapseId' }, 'error'],
		[{ status: 400 }, 'error'],
		[{ status: 429, reason: 'TooManyRequests' }, 'error'],
	] as const)('%o → %s', async (response, expected) => {
		expect(await transportAnswering(response).deliver('token', payload)).toBe(expected)
	})
})

describe('apnsReason', () => {
	it('reads the reason APNs puts in an error body', () => {
		expect(apnsReason('{"reason":"BadDeviceToken"}')).toBe('BadDeviceToken')
	})

	it('is undefined for an empty or unreadable body', () => {
		expect(apnsReason('')).toBeUndefined()
		expect(apnsReason('<html>')).toBeUndefined()
		expect(apnsReason('{"other":1}')).toBeUndefined()
	})
})
