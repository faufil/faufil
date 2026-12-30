// Every notified event [code, level, server family, channel, critical, badge], push to notify-kit.
const mockPosted: Array<Record<string, unknown>> = []
jest.mock('./notify-kit-provider', () => ({
	notifyKitProvider: {
		displayNotification: async (params: Record<string, unknown>) => {
			mockPosted.push(params)
		},
	},
}))

import { NOTIFIED_CODES, type NotificationFamily, isCriticalFamily } from '@faufil/domain'
import { NativeModules, Platform } from 'react-native'

import { displayFamilyNotification } from './index'
import { parsePushPayload, pushNotificationContent } from './push-payload'

const t = (key: string) => key

async function post(code: string, level: string, family?: string) {
	const payload = parsePushPayload(
		JSON.stringify({
			code,
			level,
			operationId: 'op-1',
			logEntryId: 'log-1',
			target: 'Me',
			renderMode: 'alert',
			...(family ? { family } : {}),
		}),
	)
	if (!payload) throw new Error('unparsed')
	mockPosted.length = 0
	await displayFamilyNotification(pushNotificationContent(payload, t))
	return mockPosted[0]
}

const EVENTS: Array<[string, string, string | undefined, string, boolean, string]> = [
	['ASSIGNMENT_CHANGED', '2', undefined, 'family-information', false, 'information'],
	['POI_ASSIGNMENT_CREATED', '2', undefined, 'family-destination', false, 'destination'],
	['POI_ASSIGNMENT_UNASSIGNED', '2', undefined, 'family-destination', false, 'destination'],
	['POI_ASSIGNMENT_ARRIVED', '2', undefined, 'family-destination', false, 'destination'],
	['ASSET_STATUS_CHANGED', '2', undefined, 'family-information', false, 'information'],
	['ASSET_TEAM_CHANGED', '2', undefined, 'family-information', false, 'information'],
	['TOUR_UPDATED', '2', undefined, 'family-information', false, 'information'],
	['MESSAGE_SENT', '2', undefined, 'family-message', false, 'message'],
	['MESSAGE_SENT', '3', undefined, 'family-urgent', true, 'urgent'],
	['ALERT_RAISED', '5', 'sos', 'family-sos', true, 'sos'],
	['ALERT_RAISED', '4', 'urgent', 'family-urgent', true, 'urgent_clock'],
	['ALERT_RAISED', '3', 'information', 'family-information', false, 'information'],
	['ALERT_ESCALATED', '4', 'sos', 'family-sos', true, 'sos'],
	['ALERT_ESCALATED', '4', 'urgent', 'family-urgent', true, 'urgent_clock'],
	['ALERT_ACKNOWLEDGED', '2', undefined, 'family-information', false, 'information'],
	['ALERT_CLOSED', '2', undefined, 'family-information', false, 'information'],
	['SOS_LIFTED', '2', 'information', 'family-information', false, 'information'],
	['OPERATION_STATUS_CHANGED', '2', undefined, 'family-destination', false, 'destination'],
	['OPERATION_OPENED', '2', 'destination', 'family-destination', false, 'destination'],
]

describe('notified events on Android', () => {
	const previous = Platform.OS
	beforeAll(() => {
		Platform.OS = 'android'
		NativeModules.NavisNotification = { initialsBadge: async () => 'file:///badge.png' }
	})
	afterAll(() => {
		Platform.OS = previous
	})

	it('covers every notified code', () => {
		expect(new Set(EVENTS.map(([code]) => code))).toEqual(new Set(NOTIFIED_CODES))
	})

	it.each(EVENTS)(
		'%s at level %s (%s): %s',
		async (code, level, sent, channel, critical, badge) => {
			const posted = await post(code, level, sent)
			expect(posted).toMatchObject({ channelId: channel, largeIcon: `notification_badge_${badge}` })
			expect(isCriticalFamily(posted.family as NotificationFamily)).toBe(critical)
		},
	)

	it('draws a Message author initials, and keeps the icon without a name', async () => {
		const shown = {
			title: 'Claire Morel',
			body: 'Rendez-vous décalé',
			data: { target: 'Messages' },
		}
		mockPosted.length = 0
		await displayFamilyNotification({
			...shown,
			family: 'message',
			badge: { authorName: 'Claire Morel' },
		})
		await displayFamilyNotification({ ...shown, family: 'message' })
		expect(mockPosted.map((p) => p.largeIcon)).toEqual([
			'file:///badge.png',
			'notification_badge_message',
		])
	})
})

// The same events on iPhone: the family reaches the provider (level and sound,
// ios-presentation.test.ts) with its badge as the thumbnail, a Message aside.
describe('notified events on iPhone', () => {
	it.each(EVENTS)('%s at level %s (%s): %s', async (code, level, sent, _channel, _c, badge) => {
		const posted = await post(code, level, sent)
		expect(posted.largeIcon).toBeUndefined()
		if (badge === 'message') expect(posted.iosAttachment).toBeUndefined()
		else expect(posted.iosAttachment).toMatch(new RegExp(`^/tmp/notification_badge_${badge}-`))
	})

	it('hands the family to the provider', async () => {
		expect((await post('ALERT_RAISED', '5', 'sos')).family).toBe('sos')
		expect((await post('MESSAGE_SENT', '3')).family).toBe('urgent')
		expect((await post('TOUR_UPDATED', '2')).family).toBe('information')
	})
})

const validPayload = {
	code: 'ASSIGNMENT_CHANGED',
	operationId: 'op-1',
	logEntryId: 'log-1',
	level: '2',
	target: 'Me',
	renderMode: 'alert',
	family: 'information',
}

describe('the family of a push payload', () => {
	// The server's family wins; without it (an older server), the `code` tells it.
	it('reads the family from the code when the server sent none', () => {
		const { family, ...withoutFamily } = validPayload
		const parse = (extra: Record<string, string>) =>
			parsePushPayload(JSON.stringify({ ...withoutFamily, ...extra }))?.family
		expect(parse({})).toBe('information')
		expect(parse({ code: 'ALERT_RAISED', level: '5', renderMode: 'critical' })).toBe('sos')
		expect(parse({ code: 'MESSAGE_SENT', level: '3' })).toBe('urgent')
		expect(parse({ code: 'POI_ASSIGNMENT_CREATED' })).toBe('destination')
		expect(parse({ family: 'bogus', code: 'MESSAGE_SENT' })).toBe('message')
		expect(parse({ family: 'urgent', code: 'ALERT_ESCALATED', level: '4' })).toBe('urgent')
	})

	it('never makes a low battery an SOS or Urgent, even from an older server', () => {
		const lowBattery = { ...validPayload, code: 'ALERT_RAISED', level: '3', renderMode: 'critical' }
		const { family, ...older } = lowBattery
		expect(parsePushPayload(JSON.stringify(older))?.family).toBe('information')
	})
})
