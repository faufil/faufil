import { becameOnline } from './connectivity-state'
import { classifySendFailure, genericFailureMessageKey } from './poi-outbox-drain'

// The line between "keep trying" and "stop and say so". Getting it wrong either
// loses a point in a dead zone or loops forever on something no retry can fix.
describe('classifySendFailure', () => {
	it('retries anything that never reached the server', () => {
		expect(classifySendFailure(new Error('Network request failed'))).toEqual({ kind: 'retry' })
		expect(classifySendFailure({ message: 'Network request failed' })).toEqual({ kind: 'retry' })
	})

	// The server failing is not the server refusing — the creation is still valid.
	it('retries a server error', () => {
		expect(classifySendFailure({ data: { httpStatus: 503 } })).toEqual({ kind: 'retry' })
	})

	// The one refusal worth waiting out: temporary by definition.
	it('retries when rate limited', () => {
		expect(classifySendFailure({ data: { httpStatus: 429 } })).toEqual({ kind: 'retry' })
	})

	describe('refusals that no retry can fix', () => {
		it('gives up when the right was revoked', () => {
			expect(classifySendFailure({ data: { httpStatus: 403, code: 'FORBIDDEN' } })).toEqual({
				kind: 'give-up',
				messageKey: 'field.poiOutbox.failureForbidden',
			})
		})

		// The POI Type was deleted while the phone had no coverage.
		it('gives up when what it referred to is gone', () => {
			expect(classifySendFailure({ data: { httpStatus: 404, code: 'NOT_FOUND' } })).toEqual({
				kind: 'give-up',
				messageKey: 'field.poiOutbox.failureNotFound',
			})
		})

		it('gives up on an id that collides with another Operation’s POI', () => {
			expect(classifySendFailure({ data: { httpStatus: 409, code: 'CONFLICT' } })).toEqual({
				kind: 'give-up',
				messageKey: 'field.poiOutbox.failureConflict',
			})
		})

		// Vague is acceptable; silence and "réessayez" are not.
		it('still names a reason for a refusal it does not recognise', () => {
			expect(classifySendFailure({ data: { httpStatus: 400 } })).toEqual({
				kind: 'give-up',
				messageKey: 'field.poiOutbox.failureRefused',
			})
		})
	})
})

// The non-POI outbox kinds have no name to interpolate into
// `field.poiOutbox.*`'s "«{{name}}»" wording; they read a kind-neutral key instead, same
// four reasons apart.
describe('genericFailureMessageKey', () => {
	it('maps each named POI refusal to its kind-neutral equivalent', () => {
		expect(genericFailureMessageKey('field.poiOutbox.failureForbidden')).toBe(
			'field.outbox.failureForbidden',
		)
		expect(genericFailureMessageKey('field.poiOutbox.failureNotFound')).toBe(
			'field.outbox.failureNotFound',
		)
		expect(genericFailureMessageKey('field.poiOutbox.failureConflict')).toBe(
			'field.outbox.failureConflict',
		)
		expect(genericFailureMessageKey('field.poiOutbox.failureRefused')).toBe(
			'field.outbox.failureRefused',
		)
	})

	it('falls back to the generic refusal for an unrecognised key', () => {
		expect(genericFailureMessageKey('field.poiOutbox.somethingNew')).toBe(
			'field.outbox.failureRefused',
		)
	})
})

// Draining on every state change would also fire on "online → online" chatter (a
// wifi handover, a signal change): a pointless burst of attempts.
describe('becameOnline', () => {
	it('is the offline → online transition', () => {
		expect(becameOnline({ online: false }, { online: true })).toBe(true)
		expect(becameOnline({ online: true }, { online: true })).toBe(false)
	})

	it('is never true when we are still offline', () => {
		expect(becameOnline({ online: false }, { online: false })).toBe(false)
		expect(becameOnline(null, { online: false })).toBe(false)
	})

	// So a launch with a full outbox and coverage drains immediately, instead of waiting
	// for the network to drop and come back.
	it('counts the first reading as a transition when it is online', () => {
		expect(becameOnline(null, { online: true })).toBe(true)
	})
})
