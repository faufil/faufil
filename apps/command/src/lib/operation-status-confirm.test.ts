import { describe, expect, it } from 'vitest'

import { statusConfirmCopyKey } from './operation-status-confirm'

describe('statusConfirmCopyKey', () => {
	it('uses the reopen copy for a closed Operation going back to open', () => {
		expect(statusConfirmCopyKey({ from: 'CLOSED', to: 'ACTIVE' })).toBe('REOPEN')
	})

	it('uses the target status copy for every other transition', () => {
		expect(statusConfirmCopyKey({ from: 'PREPARING', to: 'ACTIVE' })).toBe('ACTIVE')
		expect(statusConfirmCopyKey({ from: 'ACTIVE', to: 'CLOSED' })).toBe('CLOSED')
		expect(statusConfirmCopyKey({ from: 'ACTIVE', to: 'PREPARING' })).toBe('PREPARING')
	})
})
