// What the shade of one phone holds after a sequence of pushes: one notification per
// Alerte and one trip notification per Moyen, each event ringing once, follow-ups in silence.
interface Posted {
	id?: string
	title: string
	channelId: string
	family: string
}
const mockShade = new Map<string, Posted>()
const mockScheduled = new Map<string, { atMs: number; family?: string }>()
const mockRings: Posted[] = []
jest.mock('./notify-kit-provider', () => ({
	notifyKitProvider: {
		displayNotification: async (params: Posted) => {
			mockShade.set(params.id ?? `anonymous-${mockShade.size}`, params)
			if (params.family !== 'information') mockRings.push(params)
		},
		scheduleNotification: async (params: { id: string; atMs: number; family?: string }) => {
			mockScheduled.set(params.id, params)
			return true
		},
		cancelNotification: async (id: string) => {
			mockShade.delete(id)
			mockScheduled.delete(id)
		},
	},
}))

import { SOS_REMINDER_DELAY_MS } from './alert-follow-up'
import { displayFamilyNotification } from './index'
import { handlePushMessage, resetPushMessageDedupForTests } from './push-message'
import { resetShownNotificationKeysForTests } from './shown-notification-keys'
import { resetTripSequenceForTests } from './trip-sequence'

const deps = { translate: (key: string) => key, displayPush: displayFamilyNotification }
let entry = 0

function push(fields: Record<string, unknown>) {
	entry += 1
	return handlePushMessage(
		JSON.stringify({
			operationId: 'op-1',
			logEntryId: `log-${entry}`,
			level: '3',
			target: 'Alerts',
			renderMode: 'alert',
			...fields,
		}),
		deps,
	)
}

beforeEach(() => {
	mockShade.clear()
	mockScheduled.clear()
	mockRings.length = 0
	resetPushMessageDedupForTests()
	resetShownNotificationKeysForTests()
	resetTripSequenceForTests()
})

describe('the notifications of one Alerte', () => {
	const sos = { alertId: 'a1', alertCause: 'sos', displayKey: 'alert-a1' }
	const raised = {
		...sos,
		code: 'ALERT_RAISED',
		level: '5',
		family: 'sos',
		collapseKey: 'alert-a1',
	}
	const escalated = {
		...sos,
		code: 'ALERT_ESCALATED',
		level: '4',
		family: 'sos',
		collapseKey: 'alert-a1-escalated',
	}
	const acknowledged = {
		...sos,
		code: 'ALERT_ACKNOWLEDGED',
		family: 'information',
		collapseKey: 'alert-a1-acknowledged',
	}
	const closed = {
		...sos,
		code: 'ALERT_CLOSED',
		family: 'information',
		collapseKey: 'alert-a1-closed',
	}

	it('opens, escalates, is taken in charge and ends under one notification', async () => {
		await push(raised)
		await push(escalated)
		await push(acknowledged)
		expect([...mockShade.keys()]).toEqual(['alert-a1'])
		expect(mockShade.get('alert-a1')?.title).toBe('field.notifications.push.sosAcknowledged.title')
		await push(closed)
		expect([...mockShade.keys()]).toEqual(['alert-a1'])
		expect(mockShade.get('alert-a1')?.title).toBe('field.notifications.push.sosClosed.title')
		// The opening and the escalation rang; the taking in charge and the end did not.
		expect(mockRings.map((n) => n.family)).toEqual(['sos', 'sos'])
	})

	it('rings for the escalation while the opening is still shown', async () => {
		await push(raised)
		await push(escalated)
		expect(mockRings).toHaveLength(2)
		expect(mockShade.size).toBe(1)
	})

	it('does not ring for an opening that arrives after its taking in charge', async () => {
		await push(acknowledged)
		await push(raised)
		await push(escalated)
		expect(mockRings).toEqual([])
		expect(mockShade.get('alert-a1')?.family).toBe('information')
	})

	it('rings an SOS once more after 2 minutes, unless it is taken in charge', async () => {
		const before = Date.now()
		await push(raised)
		const reminder = mockScheduled.get('alert-a1')
		expect(reminder?.family).toBe('sos')
		expect(reminder?.atMs).toBeGreaterThanOrEqual(before + SOS_REMINDER_DELAY_MS)
		await push(acknowledged)
		expect(mockScheduled.size).toBe(0)
	})

	it('schedules no second ring for an Urgent', async () => {
		await push({ ...raised, alertCause: 'check_in_missed', level: '4', family: 'urgent' })
		expect(mockScheduled.size).toBe(0)
	})

	it('names the cause of an Alerte other than an SOS once it ends', async () => {
		await push({ ...acknowledged, alertCause: 'check_in_missed' })
		expect(mockShade.get('alert-a1')).toMatchObject({
			title: 'field.notifications.push.alertAcknowledged.title',
			body: 'field.alerts.causeCheckInMissed',
		})
	})
})

describe('the trip notification of one Moyen', () => {
	const trip = (code: string, dispatchId: string, autoAdvance = false) =>
		push({
			code,
			level: '2',
			family: 'destination',
			target: 'Me',
			dispatchId,
			displayKey: 'trip-m1',
			collapseKey: `${code}:${dispatchId}`,
			...(autoAdvance ? { autoAdvance: true } : {}),
		})

	it('rings each of ten arrivals once and each of nine passages softly, under one notification', async () => {
		await trip('POI_ASSIGNMENT_CREATED', 'd1')
		for (let point = 1; point <= 10; point++) {
			await trip('POI_ASSIGNMENT_ARRIVED', `d${point}`)
			// Another door of the same arrival rings nothing.
			await trip('POI_ASSIGNMENT_ARRIVED', `d${point}`)
			if (point < 10) await trip('POI_ASSIGNMENT_CREATED', `d${point + 1}`, true)
			expect(mockShade.size).toBe(1)
		}
		const channels = mockRings.map((n) => n.channelId)
		expect(channels.filter((id) => id === 'family-destination')).toHaveLength(11)
		expect(channels.filter((id) => id === 'family-next-point')).toHaveLength(9)
		expect(mockShade.get('trip-m1')?.title).toBe('field.notifications.push.arrival.title')
	})

	it('says « En route » for the passage to the next point', async () => {
		await trip('POI_ASSIGNMENT_CREATED', 'd2', true)
		expect(mockShade.get('trip-m1')?.title).toBe('field.notifications.push.nextPoint.title')
	})

	it('keeps a newer destination over a late arrival or withdrawal of the one before', async () => {
		await trip('POI_ASSIGNMENT_CREATED', 'd1')
		await trip('POI_ASSIGNMENT_CREATED', 'd2')
		await trip('POI_ASSIGNMENT_ARRIVED', 'd1')
		await trip('POI_ASSIGNMENT_UNASSIGNED', 'd1')
		expect(mockShade.get('trip-m1')?.title).toBe('field.notifications.push.dispatch.title')
	})

	it('replaces a destination with its withdrawal', async () => {
		await trip('POI_ASSIGNMENT_CREATED', 'd1')
		await trip('POI_ASSIGNMENT_UNASSIGNED', 'd1')
		expect(mockShade.size).toBe(1)
		expect(mockShade.get('trip-m1')?.title).toBe('field.notifications.push.unassigned.title')
	})
})
