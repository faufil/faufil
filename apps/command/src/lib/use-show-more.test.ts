import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useShowMore } from './use-show-more'

describe('useShowMore', () => {
	it('shows a hundred rows, then a hundred more each time', () => {
		const rows = Array.from({ length: 250 }, (_, index) => index)
		const { result } = renderHook(() => useShowMore(rows))
		expect(result.current.visible).toHaveLength(100)
		expect(result.current.hasMore).toBe(true)
		act(() => result.current.showMore())
		act(() => result.current.showMore())
		expect(result.current.visible).toHaveLength(250)
		expect(result.current.hasMore).toBe(false)
	})
})
