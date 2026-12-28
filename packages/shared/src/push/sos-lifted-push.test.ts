import { describe, expect, it, vi } from 'vitest'

import { buildApnsBody } from './apns-transport'
import { buildNotificationPayload, createNotificationDispatcher } from './dispatcher'
import type { PersonalNotice } from './personal-notice'
import type { DispatchLogEntry } from './resolve-recipients'
import { sosLiftedNoticeOf } from './sos-lifted-notice'
import type { NotificationPayload, NotificationTransport } from './transport'

// The person whose SOS the coordination lifted is told so, on their own text, and an
// urgent Message says « Urgent » before it is opened.
function closedEntry(overrides: Partial<DispatchLogEntry> = {}): DispatchLogEntry {
	return {
		id: 'log-1',
		operationId: 'op-1',
		authorId: 'coordinator',
		code: 'ALERT_CLOSED',
		level: '3',
		targetType: 'asset',
		targetId: 'asset-1',
		...overrides,
	}
}

const NOTICE: PersonalNotice = {
	userId: 'person',
	code: 'SOS_LIFTED',
	target: 'Me',
	collapseKey: 'alert-a1-lifted',
}

function setUp(notice: PersonalNotice | null | Error, recipients: string[]) {
	const calls: Array<{ address: string; payload: NotificationPayload }> = []
	const transport: NotificationTransport = {
		channel: 'unifiedpush',
		async deliver(address, payload) {
			calls.push({ address, payload })
			return 'delivered'
		},
	}
	const notifyByEmail = vi.fn(async () => undefined)
	const onError = vi.fn()
	const dispatcher = createNotificationDispatcher({
		transports: [transport],
		resolveRecipients: async () => recipients,
		listDevices: async (userIds) =>
			userIds.map((userId) => ({ channel: 'unifiedpush' as const, address: `device-${userId}` })),
		pruneAddress: async () => undefined,
		personalNoticeOf: async () => {
			if (notice instanceof Error) throw notice
			return notice
		},
		notifyByEmail,
		onError,
	})
	return { dispatcher, calls, notifyByEmail, onError }
}

describe('SOS lifted by the coordination', () => {
	it('tells the person on their own text, and the Responsables on theirs', async () => {
		const { dispatcher, calls } = setUp(NOTICE, ['responder'])
		await dispatcher.dispatch(closedEntry())
		expect(calls.map((call) => [call.address, call.payload.code])).toEqual([
			['device-person', 'SOS_LIFTED'],
			['device-responder', 'ALERT_CLOSED'],
		])
		const notice = calls[0].payload
		expect(notice).toMatchObject({
			target: 'Me',
			renderMode: 'alert',
			family: 'information',
			collapseKey: 'alert-a1-lifted',
			logEntryId: 'log-1',
		})
		// Signal-minimal, like every payload.
		expect(Object.keys(notice).sort()).toEqual(
			Object.keys({ ...buildNotificationPayload(closedEntry()), collapseKey: '' }).sort(),
		)
	})

	it('reaches a person who is also a Responsable once, without the Alerte e-mail', async () => {
		const { dispatcher, calls, notifyByEmail } = setUp(NOTICE, ['person', 'responder'])
		await dispatcher.dispatch(closedEntry())
		expect(calls.filter((call) => call.address === 'device-person')).toHaveLength(1)
		expect(notifyByEmail).toHaveBeenCalledWith(expect.anything(), ['responder'])
	})

	it('still pushes to the Responsables when the notice lookup fails', async () => {
		const { dispatcher, calls, onError } = setUp(new Error('db down'), ['responder'])
		await dispatcher.dispatch(closedEntry())
		expect(calls.map((call) => call.address)).toEqual(['device-responder'])
		expect(onError).toHaveBeenCalled()
	})

	it('tells nobody when the entry does not say which Alerte it closed', async () => {
		expect(await sosLiftedNoticeOf(closedEntry())).toBeNull()
	})

	it('sends the « SOS levé » text to an iPhone', () => {
		const body = buildApnsBody({ ...buildNotificationPayload(closedEntry()), code: 'SOS_LIFTED' })
		expect(body.aps).toMatchObject({
			alert: { 'title-loc-key': 'push.sosLifted.title', 'loc-key': 'push.sosLifted.body' },
		})
	})
})

describe('urgent Message', () => {
	const message = (level: string) =>
		buildNotificationPayload(
			closedEntry({ code: 'MESSAGE_SENT', level, targetType: 'message', targetId: 'm1' }),
		)

	it('has its own title on an iPhone, an ordinary one keeps the plain one', () => {
		expect(buildApnsBody(message('3')).aps).toMatchObject({
			alert: { 'title-loc-key': 'push.urgentMessage.title' },
		})
		expect(buildApnsBody(message('2')).aps).toMatchObject({
			alert: { 'title-loc-key': 'push.message.title' },
		})
	})

	it('still carries no text of the message', () => {
		expect(JSON.stringify(buildApnsBody(message('3')))).not.toMatch(/text|lat|lon/)
	})
})
