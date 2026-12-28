import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
	useNavigate: () => vi.fn(),
	useLocation: ({ select }: { select: (location: { pathname: string }) => unknown }) =>
		select({ pathname: '/operations/op-1/messages' }),
}))

const { useMapLocate } = await import('./use-map-locate')

describe('useMapLocate, a Message’s place', () => {
	it('centres on the place without selecting a Moyen, with its marker', () => {
		const selectAsset = vi.fn()
		const hook = renderHook(() => useMapLocate('op-1', selectAsset))
		act(() => hook.result.current.showOnMap(null, { lat: 45.1, lon: 5.7 }, true))
		expect(hook.result.current.locateTarget).toEqual({
			kind: 'point',
			lat: 45.1,
			lon: 5.7,
			marker: true,
		})
		expect(selectAsset).not.toHaveBeenCalled()
	})
})
