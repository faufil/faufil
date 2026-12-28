import {
	type NotifiableAlert,
	alertNotificationId,
	createAlertNotificationTracker,
} from './responder-alert-notifications'

function alert(overrides: Partial<NotifiableAlert> = {}): NotifiableAlert {
	return {
		id: 'a1',
		cause: 'sos',
		state: 'open',
		escalatedAt: null,
		userId: 'someone-else',
		...overrides,
	}
}

const ME = 'user-me'

describe('createAlertNotificationTracker', () => {
	it('notifies a new open Alerte once, not on the next poll', () => {
		const tracker = createAlertNotificationTracker()

		expect(tracker.toNotify([alert()], ME)).toEqual([alert()])
		expect(tracker.toNotify([alert()], ME)).toEqual([])
	})

	it('notifies Alertes already open on the first poll (app launch)', () => {
		const tracker = createAlertNotificationTracker()

		expect(tracker.toNotify([alert({ id: 'a1' }), alert({ id: 'a2' })], ME)).toHaveLength(2)
	})

	it('notifies once more when the Alerte escalates', () => {
		const tracker = createAlertNotificationTracker()
		tracker.toNotify([alert()], ME)

		const escalated = alert({ escalatedAt: new Date('2026-12-23T10:10:00Z') })
		expect(tracker.toNotify([escalated], ME)).toEqual([escalated])
		expect(tracker.toNotify([escalated], ME)).toEqual([])
	})

	it('does not notify an Alerte taken in charge or closed', () => {
		const tracker = createAlertNotificationTracker()

		expect(
			tracker.toNotify(
				[alert({ id: 'a1', state: 'acknowledged' }), alert({ id: 'a2', state: 'closed' })],
				ME,
			),
		).toEqual([])
	})

	it('does not notify the Alerte the person raised themself', () => {
		const tracker = createAlertNotificationTracker()

		expect(tracker.toNotify([alert({ userId: ME })], ME)).toEqual([])
	})
})

describe('alertNotificationId', () => {
	it('is stable per Alerte, and changes once escalated', () => {
		expect(alertNotificationId(alert())).toBe(alertNotificationId(alert()))
		expect(alertNotificationId(alert({ escalatedAt: new Date() }))).not.toBe(
			alertNotificationId(alert()),
		)
	})
})
