import { radioGeneration } from './radio-generation'

// The technology an iPhone reports (Android's numbers are covered in network.test.ts).
describe('radioGeneration', () => {
	it('gives the generation an iPhone reports', () => {
		expect(radioGeneration('CTRadioAccessTechnologyGPRS')).toBe('2g')
		expect(radioGeneration('CTRadioAccessTechnologyEdge')).toBe('2g')
		expect(radioGeneration('CTRadioAccessTechnologyWCDMA')).toBe('3g')
		expect(radioGeneration('CTRadioAccessTechnologyHSDPA')).toBe('3g')
		expect(radioGeneration('CTRadioAccessTechnologyLTE')).toBe('4g')
		expect(radioGeneration('CTRadioAccessTechnologyNRNSA')).toBe('5g')
		expect(radioGeneration('CTRadioAccessTechnologyNR')).toBe('5g')
	})

	it('gives nothing for a technology it does not know', () => {
		expect(radioGeneration('CTRadioAccessTechnologySomethingNew')).toBeUndefined()
		expect(radioGeneration('CTRadioAccessTechnologytoString')).toBeUndefined()
		expect(radioGeneration('LTE')).toBeUndefined()
		expect(radioGeneration(null)).toBeUndefined()
	})
})
