import { describe, expect, it } from 'vitest'

import { currentLevel } from './server-load-level'

describe('currentLevel', () => {
	it('colours a resource from its current percentage only', () => {
		expect(currentLevel('cpu', 40)).toBe('ok')
		expect(currentLevel('memory', 94)).toBe('alert')
		expect(currentLevel('disk', 86)).toBe('warn')
		expect(currentLevel('network', null)).toBe('ok')
	})
})
