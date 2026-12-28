import { sosButtonShown } from './sos-button'

describe('sosButtonShown without a Moyen', () => {
	const on = { sosEnabled: true, status: 'ACTIVE' }

	it('is hidden once the server answered « no Moyen »', () => {
		expect(sosButtonShown(on, { kind: 'none' }, true)).toBe(false)
		expect(sosButtonShown(on, { kind: 'refused', entryId: 'entry-1' }, true)).toBe(false)
	})

	it('stays, and can be lifted, while a SOS stands after the Moyen is gone', () => {
		expect(sosButtonShown(on, { kind: 'queued' }, true)).toBe(true)
		expect(sosButtonShown(on, { kind: 'sent', alertId: 'a' }, true)).toBe(true)
		expect(sosButtonShown(on, { kind: 'acknowledged', alertId: 'a' }, true)).toBe(true)
	})
})
