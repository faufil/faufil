let mockHasCriticalEntitlement = false
jest.mock('./critical-entitlement', () => ({
	get HAS_CRITICAL_ALERTS_ENTITLEMENT() {
		return mockHasCriticalEntitlement
	},
}))

import { iosCriticalFields } from './ios-critical'

describe('iosCriticalFields', () => {
	it('makes a critical notification an iOS Critical Alert with the entitlement', () => {
		mockHasCriticalEntitlement = true
		expect(iosCriticalFields(true)).toEqual({ ios: { critical: true, criticalVolume: 1.0 } })
	})

	// Without Apple's entitlement it stays ordinary, rather than asking iOS for what
	// it won't grant.
	it('leaves it ordinary without the entitlement', () => {
		mockHasCriticalEntitlement = false
		expect(iosCriticalFields(true)).toEqual({})
	})

	it('leaves an ordinary notification ordinary', () => {
		mockHasCriticalEntitlement = true
		expect(iosCriticalFields(false)).toEqual({})
	})
})
