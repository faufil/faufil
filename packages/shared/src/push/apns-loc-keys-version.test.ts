import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { type ApnsConfig, createApnsTransport } from './apns-transport'
import { createNotificationDispatcher } from './dispatcher'
import type { DispatchLogEntry } from './resolve-recipients'
import type { DeliveryDevice, NotificationPayload, NotificationTransport } from './transport'

// The server ships before the app: an iPhone whose build predates `push.urgentMessage`
// and `push.sosLifted` gets a text its Localizable.strings already has, never a raw key.

// A throwaway EC P-256 key, the shape of an Apple `.p8`, so the provider JWT can be signed.
const { privateKey } = generateKeyPairSync('ec', {
	namedCurve: 'P-256',
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' },
})

const config: ApnsConfig = {
	keyP8: privateKey,
	keyId: 'KEY',
	teamId: 'TEAM',
	bundleId: 'com.navisfield',
	production: false,
}

const payload = (code: string, level = 'info'): NotificationPayload => ({
	code,
	operationId: 'op',
	logEntryId: 'entry',
	level,
	target: 'Me',
	renderMode: 'alert',
	family: 'information',
})

async function locKeysSent(sent: NotificationPayload, appVersion: string | null | undefined) {
	const bodies: string[] = []
	const transport = createApnsTransport(config, {
		send: async (request) => {
			bodies.push(request.body)
			return { status: 200 }
		},
		now: () => 1,
	})
	await transport.deliver('token', sent, appVersion === undefined ? undefined : { appVersion })
	return (JSON.parse(bodies[0]) as { aps: { alert: Record<string, string> } }).aps.alert
}

describe('APNs loc-keys by App Terrain build', () => {
	const urgent = payload('MESSAGE_SENT', '3')
	const lifted = payload('SOS_LIFTED')

	it.each([
		['an older build', '1.63.0 (1934)'],
		['an unknown build', null],
		['an unreadable version', 'dev'],
		['no device info', undefined],
	])('%s keeps the texts it already has', async (_case, appVersion) => {
		expect(await locKeysSent(urgent, appVersion)).toEqual({
			'title-loc-key': 'push.message.title',
			'loc-key': 'push.message.body',
		})
		expect(await locKeysSent(lifted, appVersion)).toEqual({
			'title-loc-key': 'push.generic.title',
			'loc-key': 'push.generic.body',
		})
	})

	it.each(['1.64.0 (2001)', '1.70.2', '2.0.0'])('%s gets the new texts', async (appVersion) => {
		expect(await locKeysSent(urgent, appVersion)).toEqual({
			'title-loc-key': 'push.urgentMessage.title',
			'loc-key': 'push.urgentMessage.body',
		})
		expect(await locKeysSent(lifted, appVersion)).toEqual({
			'title-loc-key': 'push.sosLifted.title',
			'loc-key': 'push.sosLifted.body',
		})
	})

	// The withdrawal, the end of an SOS, the passage to the next point.
	it.each<[string, NotificationPayload, string, string]>([
		['a withdrawal', payload('POI_ASSIGNMENT_UNASSIGNED'), 'unassigned', 'dispatch'],
		[
			'an SOS taken in charge',
			{ ...payload('ALERT_ACKNOWLEDGED'), alertCause: 'sos' },
			'sosAcknowledged',
			'generic',
		],
		['an Alerte closed', payload('ALERT_CLOSED'), 'alertClosed', 'generic'],
		[
			'the next point',
			{ ...payload('POI_ASSIGNMENT_CREATED'), autoAdvance: true },
			'nextPoint',
			'dispatch',
		],
	])('%s: the new text from 1.65.0, an older one before', async (_case, sent, stem, older) => {
		expect((await locKeysSent(sent, '1.65.0'))['title-loc-key']).toBe(`push.${stem}.title`)
		expect((await locKeysSent(sent, '1.64.0'))['title-loc-key']).toBe(`push.${older}.title`)
	})

	it('leaves a text every build has alone', async () => {
		expect((await locKeysSent(payload('MESSAGE_SENT', '2'), null))['loc-key']).toBe(
			'push.message.body',
		)
	})

	it('the dispatcher hands each device its registered build', async () => {
		const seen: Array<DeliveryDevice | undefined> = []
		const transport: NotificationTransport = {
			channel: 'apns',
			async deliver(_address, _payload, device) {
				seen.push(device)
				return 'delivered'
			},
		}
		const dispatcher = createNotificationDispatcher({
			transports: [transport],
			resolveRecipients: async () => ['u1'],
			listDevices: async () => [
				{ channel: 'apns', address: 'a', appVersion: '1.64.0 (2001)' },
				{ channel: 'apns', address: 'b' },
			],
			pruneAddress: async () => 0,
		})
		const entry: DispatchLogEntry = {
			id: 'entry',
			operationId: 'op',
			code: 'MESSAGE_SENT',
			level: '3',
			authorId: 'pc',
			targetType: null,
			targetId: null,
		}
		await dispatcher.dispatch(entry)
		expect(seen).toEqual([{ appVersion: '1.64.0 (2001)' }, { appVersion: null }])
	})
})
