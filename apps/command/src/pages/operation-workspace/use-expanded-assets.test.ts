import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useExpandedAssets } from './use-expanded-assets'

const ASSETS = [{ id: 'vsav-1' }, { id: 'vsav-2' }]

describe('useExpandedAssets', () => {
	it('toggles one Moyen without touching the other', () => {
		const { result } = renderHook(() => useExpandedAssets(ASSETS))
		act(() => result.current.toggle('vsav-1'))
		expect(result.current.isExpanded('vsav-1')).toBe(true)
		expect(result.current.isExpanded('vsav-2')).toBe(false)
		act(() => result.current.toggle('vsav-1'))
		expect(result.current.isExpanded('vsav-1')).toBe(false)
	})

	it('expand keeps an already expanded Moyen open', () => {
		const { result } = renderHook(() => useExpandedAssets(ASSETS))
		act(() => result.current.expand('vsav-1'))
		act(() => result.current.expand('vsav-1'))
		expect(result.current.isExpanded('vsav-1')).toBe(true)
	})

	it('toggleAll expands every Moyen, then collapses them all', () => {
		const { result } = renderHook(() => useExpandedAssets(ASSETS))
		act(() => result.current.toggleAll())
		expect(result.current.allExpanded).toBe(true)
		expect(result.current.isExpanded('vsav-2')).toBe(true)
		act(() => result.current.toggleAll())
		expect(result.current.allExpanded).toBe(false)
		expect(result.current.isExpanded('vsav-1')).toBe(false)
	})
})
