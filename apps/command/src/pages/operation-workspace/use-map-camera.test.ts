import { renderHook } from '@testing-library/react'
import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_MAP_CENTER } from './default-map-center'
import { useMapCamera } from './use-map-camera'

type Props = Parameters<typeof useMapCamera>[0]

function fakeMap() {
	return {
		getCenter: () => ({ lat: DEFAULT_MAP_CENTER.lat, lng: DEFAULT_MAP_CENTER.lon }),
		flyTo: vi.fn(),
		fitBounds: vi.fn(),
		resize: vi.fn(),
	}
}

function setUp(overrides: Partial<Props> = {}) {
	const map = fakeMap()
	const base: Props = {
		mapRef: { current: map as unknown as MapRef } as RefObject<MapRef | null>,
		mapContainerRef: { current: null },
		mapLoaded: true,
		operationId: 'op-1',
		initialCenter: undefined,
		initial: [
			{ lat: 45, lon: 5 },
			{ lat: 45.1, lon: 5.1 },
		],
		pois: [],
		perimeter: null,
		centeredAssetId: null,
		positions: {},
		...overrides,
	}
	const hook = renderHook((props: Props) => useMapCamera(props), { initialProps: base })
	return { map, base, ...hook }
}

describe('useMapCamera', () => {
	beforeEach(() => window.localStorage.clear())

	it('frames the Operation once, even when its items change afterwards', () => {
		const { map, base, rerender } = setUp()
		expect(map.fitBounds).toHaveBeenCalledTimes(1)

		rerender({ ...base, initial: [...(base.initial ?? []), { lat: 46, lon: 6 }] })
		rerender({ ...base, pois: [{ lat: 44, lon: 4 }] })
		expect(map.fitBounds).toHaveBeenCalledTimes(1)
		expect(map.flyTo).not.toHaveBeenCalled()
	})

	it('does not frame when the URL already carries a position', () => {
		const { map } = setUp({ initialCenter: { lat: 43, lon: 3 } })
		expect(map.fitBounds).not.toHaveBeenCalled()
		expect(map.flyTo).not.toHaveBeenCalled()
	})

	it('waits for the positions and the POI before framing', () => {
		const { map, base, rerender } = setUp({ pois: undefined })
		expect(map.fitBounds).not.toHaveBeenCalled()

		rerender({ ...base, pois: [] })
		expect(map.fitBounds).toHaveBeenCalledTimes(1)
	})

	it('frames the first item of an Operation that started empty', () => {
		const { map, base, rerender } = setUp({ initial: [] })
		expect(map.flyTo).not.toHaveBeenCalled()

		rerender({ ...base, initial: [{ lat: 45, lon: 5 }] })
		expect(map.flyTo).toHaveBeenCalledTimes(1)
	})
})
