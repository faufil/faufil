import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// "show this on the map" has to work from every tab of the Operation.
let pathname = '/operations/op-1/equipes'
const navigate = vi.fn()
vi.mock('@tanstack/react-router', () => ({
	useNavigate: () => navigate,
	useLocation: ({ select }: { select: (location: { pathname: string }) => unknown }) =>
		select({ pathname }),
}))

const { useMapLocate } = await import('./use-map-locate')

const POINT = { lat: 45.1, lon: 5.7 }
const selectAsset = vi.fn()

function showOnMap(point: typeof POINT | null) {
	const hook = renderHook(() => useMapLocate('op-1', selectAsset))
	act(() => hook.result.current.showOnMap('asset-a', point))
	return hook.result.current
}

beforeEach(() => vi.clearAllMocks())

describe('useMapLocate', () => {
	it.each(['/operations/op-1/parametres/reglages', '/operations/op-1/parametres/equipes'])(
		'opens the map already centred on the point from %s',
		(from) => {
			pathname = from
			expect(showOnMap(POINT).locateTarget).toBeNull()
			expect(selectAsset).toHaveBeenCalledWith('asset-a')
			const options = navigate.mock.calls[0]?.[0]
			expect(options.to).toBe('/operations/$operationId/equipes')
			expect(options.search({})).toEqual({ ...POINT, zoom: 14 })
		},
	)

	it('moves the map in place when the tab already shows it', () => {
		pathname = '/operations/op-1/messages'
		expect(showOnMap(POINT).locateTarget).toEqual({ kind: 'point', ...POINT })
		expect(navigate).not.toHaveBeenCalled()
	})

	it('leaves the time travel replay for the live map', () => {
		pathname = '/operations/op-1/timeTravel'
		expect(showOnMap(POINT).locateTarget).toEqual({ kind: 'point', ...POINT })
		expect(navigate.mock.calls[0]?.[0].to).toBe('/operations/$operationId/equipes')
	})

	it('opens the map without moving the camera when no position is known', () => {
		pathname = '/operations/op-1/parametres/reglages'
		showOnMap(null)
		expect(navigate.mock.calls[0]?.[0].search({ zoom: 9 })).toEqual({ zoom: 9 })
	})
})
