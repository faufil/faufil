import { toPhoneNetwork } from './network'

// The raw network the Android module writes, turned into the server's value.
describe('toPhoneNetwork', () => {
	it('keeps Wi-Fi and no network as they are', () => {
		expect(toPhoneNetwork('wifi', 13)).toBe('wifi')
		expect(toPhoneNetwork('none', null)).toBe('none')
	})

	it('gives the generation of a mobile network', () => {
		expect(toPhoneNetwork('cellular', 16)).toBe('2g') // GSM
		expect(toPhoneNetwork('cellular', 2)).toBe('2g') // EDGE
		expect(toPhoneNetwork('cellular', 15)).toBe('3g') // HSPA+
		expect(toPhoneNetwork('cellular', 13)).toBe('4g') // LTE
		expect(toPhoneNetwork('cellular', 19)).toBe('4g') // LTE_CA
		expect(toPhoneNetwork('cellular', 20)).toBe('5g') // NR
	})

	it('says cellular when Android does not give the generation', () => {
		// Android 12 and earlier without READ_PHONE_STATE: no networkType at all.
		expect(toPhoneNetwork('cellular', undefined)).toBe('cellular')
		expect(toPhoneNetwork('cellular', 0)).toBe('cellular') // NETWORK_TYPE_UNKNOWN
		expect(toPhoneNetwork('cellular', 18)).toBe('cellular') // IWLAN
		expect(toPhoneNetwork('cellular', 99)).toBe('cellular')
	})

	it('says other for a cable or another transport', () => {
		expect(toPhoneNetwork('ethernet', null)).toBe('other')
		expect(toPhoneNetwork('other', null)).toBe('other')
	})

	it('leaves the network out when the phone could not read it', () => {
		expect(toPhoneNetwork(undefined, 13)).toBeNull()
		expect(toPhoneNetwork('bluetooth?', 13)).toBeNull()
	})
})
