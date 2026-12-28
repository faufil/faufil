import { resolveNextDisclosure } from './permission-disclosure-sequence'

// The six cases from the ticket's own Testing Decisions, verbatim.
describe('resolveNextDisclosure', () => {
	it('shows nothing when nothing is acknowledged and no Assignment is held', () => {
		expect(
			resolveNextDisclosure({
				assignmentHeld: false,
				locationAcknowledged: false,
				notificationsAcknowledged: false,
				notificationsGranted: false,
			}),
		).toBeNull()
	})

	it('shows only the position disclosure once an Assignment is held and it is unacknowledged', () => {
		expect(
			resolveNextDisclosure({
				assignmentHeld: true,
				locationAcknowledged: false,
				notificationsAcknowledged: false,
				notificationsGranted: false,
			}),
		).toBe('location')
	})

	it('shows the notifications disclosure once position is acknowledged and notifications are neither acknowledged nor granted', () => {
		expect(
			resolveNextDisclosure({
				assignmentHeld: true,
				locationAcknowledged: true,
				notificationsAcknowledged: false,
				notificationsGranted: false,
			}),
		).toBe('notifications')
	})

	it('shows nothing once both are acknowledged, regardless of the system permission state', () => {
		expect(
			resolveNextDisclosure({
				assignmentHeld: true,
				locationAcknowledged: true,
				notificationsAcknowledged: true,
				notificationsGranted: false,
			}),
		).toBeNull()
		expect(
			resolveNextDisclosure({
				assignmentHeld: true,
				locationAcknowledged: true,
				notificationsAcknowledged: true,
				notificationsGranted: true,
			}),
		).toBeNull()
	})

	// "Plus tard" itself persists nothing (that's MainTabs/disclosure-acknowledgement's
	// job, not this pure function's) — what this function must guarantee is that calling
	// it again with the same, still-unacknowledged state answers the same way, so the
	// notifications disclosure genuinely "comes back" rather than being silently
	// remembered as dismissed by the function itself.
	it('answers the same way on a repeated call with unchanged state ("Plus tard" persists nothing)', () => {
		const state = {
			assignmentHeld: true,
			locationAcknowledged: true,
			notificationsAcknowledged: false,
			notificationsGranted: false,
		}
		expect(resolveNextDisclosure(state)).toBe('notifications')
		expect(resolveNextDisclosure(state)).toBe('notifications')
	})

	// Never both at once — the regression this ticket exists to prevent. Covered here by
	// construction (the return type is a single value, not a list) and reasserted
	// explicitly for the one state where both are simultaneously unacknowledged.
	it('never returns both disclosures at once', () => {
		const result = resolveNextDisclosure({
			assignmentHeld: true,
			locationAcknowledged: false,
			notificationsAcknowledged: false,
			notificationsGranted: false,
		})
		expect(result).toBe('location')
		expect(result).not.toBe('notifications')
	})

	it('shows nothing when notifications are already granted at the system level, even unacknowledged', () => {
		expect(
			resolveNextDisclosure({
				assignmentHeld: true,
				locationAcknowledged: true,
				notificationsAcknowledged: false,
				notificationsGranted: true,
			}),
		).toBeNull()
	})
})
