import { sosLiftedKeyFor } from './sos-lifted'

// The phone tells its person that the coordination lifted their SOS, not when they
// lifted it themselves, and never for someone else's Alerte.
const ME = 'user-me'

function alert(overrides: Partial<Parameters<typeof sosLiftedKeyFor>[0]> = {}) {
	return {
		id: 'alert-1',
		cause: 'sos',
		state: 'closed',
		userId: ME,
		closedBy: 'coordinator',
		...overrides,
	}
}

describe('sosLiftedKeyFor', () => {
	it('answers the shared key when the coordination lifted my SOS', () => {
		expect(sosLiftedKeyFor(alert(), ME)).toBe('alert-alert-1-lifted')
	})

	it('is silent when I lifted it myself', () => {
		expect(sosLiftedKeyFor(alert({ closedBy: ME }), ME)).toBeNull()
	})

	it("is silent for a crewmate's SOS on the same Moyen", () => {
		expect(sosLiftedKeyFor(alert({ userId: 'crewmate' }), ME)).toBeNull()
	})

	it('is silent while the SOS still stands, or for another cause', () => {
		expect(sosLiftedKeyFor(alert({ state: 'acknowledged' }), ME)).toBeNull()
		expect(sosLiftedKeyFor(alert({ cause: 'signal_lost' }), ME)).toBeNull()
	})

	it('is silent for a closure nobody made, or with no session', () => {
		expect(sosLiftedKeyFor(alert({ closedBy: null }), ME)).toBeNull()
		expect(sosLiftedKeyFor(alert(), undefined)).toBeNull()
	})
})
