import { describe, expect, it } from 'vitest'

import { testProcessesFrom } from './test-machine'

describe('testProcessesFrom', () => {
	it('takes the number the machine asks for', () => {
		expect(testProcessesFrom('4')).toBe(4)
	})

	it('keeps 2 processes without a usable number', () => {
		for (const value of [undefined, '', '0', '-1', '2.5', 'four']) {
			expect(testProcessesFrom(value)).toBe(2)
		}
	})
})
