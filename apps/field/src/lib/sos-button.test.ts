import { sosButtonShown } from './sos-button'

describe('sosButtonShown', () => {
	const on = { sosEnabled: true, status: 'ACTIVE' }
	const off = { sosEnabled: false, status: 'ACTIVE' }

	it('is hidden until the Operation is loaded', () => {
		expect(sosButtonShown(undefined, { kind: 'none' })).toBe(false)
	})

	it('follows the setting and the Operation status when no SOS stands', () => {
		expect(sosButtonShown(on, { kind: 'none' })).toBe(true)
		expect(sosButtonShown(off, { kind: 'none' })).toBe(false)
		expect(sosButtonShown({ sosEnabled: true, status: 'CLOSED' }, { kind: 'none' })).toBe(false)
		expect(sosButtonShown(off, { kind: 'refused', entryId: 'entry-1' })).toBe(false)
	})

	it('stays while a SOS is queued, sent or acknowledged, even switched off', () => {
		expect(sosButtonShown(off, { kind: 'queued' })).toBe(true)
		expect(sosButtonShown(off, { kind: 'sent', alertId: 'a' })).toBe(true)
		expect(sosButtonShown(undefined, { kind: 'acknowledged', alertId: 'a' })).toBe(true)
	})
})
