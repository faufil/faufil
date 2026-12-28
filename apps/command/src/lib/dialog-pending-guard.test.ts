import { describe, expect, it, vi } from 'vitest'

import { guardOpenChangeWhilePending } from './dialog-pending-guard'

describe('guardOpenChangeWhilePending', () => {
	it('blocks a close attempt while pending', () => {
		const onOpenChange = vi.fn()
		guardOpenChangeWhilePending(true, onOpenChange)(false)
		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('lets a close through once no longer pending', () => {
		const onOpenChange = vi.fn()
		guardOpenChangeWhilePending(false, onOpenChange)(false)
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('never blocks opening, pending or not', () => {
		const onOpenChange = vi.fn()
		guardOpenChangeWhilePending(true, onOpenChange)(true)
		expect(onOpenChange).toHaveBeenCalledWith(true)
	})
})
