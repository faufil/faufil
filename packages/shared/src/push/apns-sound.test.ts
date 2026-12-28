import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import type { LogEntryEventCode, NotificationFamily } from '@faufil/domain'

import { createApnsTransport } from './apns-transport'
import { createDeviceDelivery } from './device-delivery'
import { buildNotificationPayload } from './dispatcher'
import type { DispatchLogEntry } from './resolve-recipients'

const { privateKey } = generateKeyPairSync('ec', {
	namedCurve: 'P-256',
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' },
})
const config = {
	keyP8: privateKey,
	keyId: 'KEY123',
	teamId: 'TEAM123',
	bundleId: 'com.navisfield',
	production: false,
}

// What each family asks of the iPhone, through the device delivery that
// downgrades `critical` for a device without the grant (device-delivery.ts).
describe('the APNs body of each family, with and without criticalGranted', () => {
	const FAMILIES: Array<[NotificationFamily, LogEntryEventCode, string]> = [
		['sos', 'ALERT_RAISED', '5'],
		['urgent', 'MESSAGE_SENT', '3'],
		['message', 'MESSAGE_SENT', '2'],
		['destination', 'POI_ASSIGNMENT_CREATED', '2'],
		['information', 'ASSIGNMENT_CHANGED', '2'],
	]
	// [family, criticalGranted, interruption-level, sound (absent: none)]
	const EXPECTED: Array<[NotificationFamily, boolean, string, unknown]> = [
		['sos', true, 'critical', { critical: 1, name: 'faufil_sos.wav', volume: 1 }],
		['sos', false, 'time-sensitive', 'faufil_sos.wav'],
		['urgent', true, 'critical', { critical: 1, name: 'faufil_urgent.wav', volume: 1 }],
		['urgent', false, 'time-sensitive', 'faufil_urgent.wav'],
		['message', true, 'active', 'faufil_message.wav'],
		['message', false, 'active', 'faufil_message.wav'],
		['destination', true, 'active', 'faufil_destination.wav'],
		['destination', false, 'active', 'faufil_destination.wav'],
		['information', true, 'passive', undefined],
		['information', false, 'passive', undefined],
	]

	async function apsSentTo(family: NotificationFamily, criticalGranted: boolean) {
		const [, code, level] = FAMILIES.find(([f]) => f === family) ?? FAMILIES[0]
		const entry: DispatchLogEntry = {
			id: 'log-1',
			operationId: 'op-1',
			authorId: null,
			code,
			level,
			targetType: null,
			targetId: null,
		}
		const bodies: string[] = []
		const deliver = createDeviceDelivery({
			transports: [
				createApnsTransport(config, {
					send: async ({ body }) => {
						bodies.push(body)
						return { status: 200 }
					},
				}),
			],
			listDevices: async () => [{ channel: 'apns', address: 'tok', criticalGranted }],
			pruneAddress: async () => {},
		})
		await deliver(['u1'], async () => buildNotificationPayload(entry))
		return JSON.parse(bodies[0] ?? '{}').aps as Record<string, unknown>
	}

	it.each(EXPECTED)('%s, criticalGranted %s: %s', async (family, granted, level, sound) => {
		const aps = await apsSentTo(family, granted)
		expect(aps['interruption-level']).toBe(level)
		expect(aps.sound).toEqual(sound)
		expect('sound' in aps).toBe(sound !== undefined)
	})
})
