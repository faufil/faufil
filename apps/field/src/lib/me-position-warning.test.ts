import { resolveMePositionWarning } from './me-position-warning'

// The amber row on Moi follows the states Plus shows.
const base = { operationClosed: false, locationDenied: false }

describe('resolveMePositionWarning', () => {
	it('warns of a stale position', () => {
		expect(resolveMePositionWarning({ ...base, badge: 'stalled' })).toBe('stalled')
	})

	it('warns while waiting to send', () => {
		expect(resolveMePositionWarning({ ...base, badge: 'waiting' })).toBe('waiting')
	})

	it('says nothing while the position leaves', () => {
		expect(resolveMePositionWarning({ ...base, badge: 'transmitting' })).toBeNull()
	})

	it('says nothing during a Pause', () => {
		expect(resolveMePositionWarning({ ...base, badge: 'paused' })).toBeNull()
	})

	it('says nothing once the Operation is closed', () => {
		expect(
			resolveMePositionWarning({ ...base, badge: 'stalled', operationClosed: true }),
		).toBeNull()
	})

	it('says nothing when location is refused: a banner already does', () => {
		expect(resolveMePositionWarning({ ...base, badge: 'waiting', locationDenied: true })).toBeNull()
	})
})
