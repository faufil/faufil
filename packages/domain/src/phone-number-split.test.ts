import { describe, expect, it } from 'vitest'

import { toE164 } from './phone-number'
import { splitE164 } from './phone-number-split'

describe('splitE164', () => {
	it.each([
		['+33612345678', 'FR', { country: 'FR', national: '612345678' }],
		['+41791234567', 'FR', { country: 'CH', national: '791234567' }],
		// A shared calling code keeps the country already picked when it has that code.
		['+14155552671', 'CA', { country: 'CA', national: '4155552671' }],
		['+14155552671', 'FR', { country: 'US', national: '4155552671' }],
		['+447700900123', 'FR', { country: 'GB', national: '7700900123' }],
	])('%s (picked %s)', (e164, picked, expected) => {
		expect(splitE164(e164, picked)).toEqual(expected)
	})

	it('gives back what toE164 reads', () => {
		const { country, national } = splitE164('+390612345678', 'FR')
		expect(toE164(country, national)).toEqual({ ok: true, e164: '+390612345678' })
	})
})
