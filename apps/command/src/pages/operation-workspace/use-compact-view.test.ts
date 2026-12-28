import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useCompactView } from './use-compact-view'

describe('useCompactView', () => {
	afterEach(() => window.localStorage.clear())

	it('starts detailed', () => {
		expect(renderHook(useCompactView).result.current.compact).toBe(false)
	})

	it('is remembered across a reload, both ways', () => {
		const first = renderHook(useCompactView)
		act(() => first.result.current.toggleCompact())
		first.unmount()
		const second = renderHook(useCompactView)
		expect(second.result.current.compact).toBe(true)
		act(() => second.result.current.toggleCompact())
		second.unmount()
		expect(renderHook(useCompactView).result.current.compact).toBe(false)
	})
})
