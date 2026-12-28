import { shouldOfferBatteryOptimizationExemption } from './battery-optimization'
import type { BatteryOptimizationStatus } from './location/types'

function status(overrides: Partial<BatteryOptimizationStatus> = {}): BatteryOptimizationStatus {
	return { available: true, exempt: false, seen: false, lastSeenAt: null, ...overrides }
}

describe('shouldOfferBatteryOptimizationExemption', () => {
	it('offers the action on a capable, un-exempted device that has never been sent to the screen', () => {
		expect(shouldOfferBatteryOptimizationExemption(status())).toBe(true)
	})

	// AC: "L'action n'apparaît que si l'app n'est pas déjà exemptée."
	it('stays hidden once the app is already exempted', () => {
		expect(shouldOfferBatteryOptimizationExemption(status({ exempt: true }))).toBe(false)
	})

	// AC: "Une redirection déjà vue et refusée n'est pas re-proposée à chaque ouverture."
	it('stays hidden once the system screen has already been shown and declined', () => {
		expect(
			shouldOfferBatteryOptimizationExemption(
				status({ seen: true, lastSeenAt: new Date('2026-08-12T10:00:00Z') }),
			),
		).toBe(false)
	})

	it('stays hidden on a device whose manufacturer/model has no such settings screen', () => {
		expect(shouldOfferBatteryOptimizationExemption(status({ available: false }))).toBe(false)
	})

	it('stays hidden before the status has been read, and on a provider without the API (iOS, foreground-only)', () => {
		expect(shouldOfferBatteryOptimizationExemption(null)).toBe(false)
		expect(shouldOfferBatteryOptimizationExemption(undefined)).toBe(false)
	})
})
