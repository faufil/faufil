import { renderHook } from '@testing-library/react'
import type { MapLayerMouseEvent } from 'maplibre-gl'
import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import { describe, expect, it, vi } from 'vitest'

import { useMapCanvasMenu } from './use-map-canvas-menu'
import type { ZoneContextMenuState } from './use-map-context-menus'

const zone = { id: 'z1' } as ZoneContextMenuState['zone']

function setUp(
	overrides: Partial<Parameters<typeof useMapCanvasMenu>[0]> = {},
	zoneUnderCursor: string | null = null,
) {
	let handler: ((event: MapLayerMouseEvent) => void) | undefined
	const map = {
		on: vi.fn((_type: string, fn: typeof handler) => {
			handler = fn
		}),
		off: vi.fn(),
		queryRenderedFeatures: vi.fn(() =>
			zoneUnderCursor ? [{ properties: { zoneId: zoneUnderCursor } }] : [],
		),
	}
	const mapRef = { current: { getMap: () => map } as unknown as MapRef } as RefObject<MapRef | null>
	const spies = {
		placeAndDispatchAt: vi.fn(),
		openZoneMenu: vi.fn(),
		openMapMenu: vi.fn(),
	}
	renderHook(() =>
		useMapCanvasMenu({
			mapRef,
			mapLoaded: true,
			zoneById: new Map([['z1', zone]]),
			canManage: true,
			drawSessionOpen: false,
			shown3d: false,
			selectedAssetIds: new Set(),
			...spies,
			...overrides,
		}),
	)
	const preventDefault = vi.fn()
	const rightClick = (altKey = false) =>
		handler?.({
			point: { x: 1, y: 2 },
			lngLat: { lat: 45, lng: 5 },
			originalEvent: { clientX: 10, clientY: 20, altKey },
			preventDefault,
		} as unknown as MapLayerMouseEvent)
	return { ...spies, rightClick, preventDefault }
}

describe('useMapCanvasMenu', () => {
	it('opens the Zone menu on a right-click over a Zone', () => {
		const { rightClick, openZoneMenu, openMapMenu, preventDefault } = setUp({}, 'z1')
		rightClick()
		expect(openZoneMenu).toHaveBeenCalledWith({ zone, x: 10, y: 20 })
		expect(openMapMenu).not.toHaveBeenCalled()
		expect(preventDefault).toHaveBeenCalled()
	})

	it('opens the map menu on a right-click over the background', () => {
		const { rightClick, openMapMenu } = setUp()
		rightClick()
		expect(openMapMenu).toHaveBeenCalledWith({ lat: 45, lon: 5, x: 10, y: 20 })
	})

	it('sends the selection there on Alt and right-click, without a menu', () => {
		const { rightClick, placeAndDispatchAt, openMapMenu } = setUp({
			selectedAssetIds: new Set(['a1', 'a2']),
		})
		rightClick(true)
		expect(placeAndDispatchAt).toHaveBeenCalledWith(45, 5, ['a1', 'a2'])
		expect(openMapMenu).not.toHaveBeenCalled()
	})

	it('opens the menu instead of sending the selection when the map is in 3D', () => {
		const { rightClick, placeAndDispatchAt, openMapMenu } = setUp({
			shown3d: true,
			selectedAssetIds: new Set(['a1']),
		})
		rightClick(true)
		expect(placeAndDispatchAt).not.toHaveBeenCalled()
		expect(openMapMenu).toHaveBeenCalled()
	})

	it('opens the ordinary menu on Alt and right-click with nothing selected', () => {
		const { rightClick, placeAndDispatchAt, openMapMenu } = setUp()
		rightClick(true)
		expect(placeAndDispatchAt).not.toHaveBeenCalled()
		expect(openMapMenu).toHaveBeenCalled()
	})

	it('leaves the background alone while drawing, but still opens a Zone menu', () => {
		const drawing = setUp({ drawSessionOpen: true, selectedAssetIds: new Set(['a1']) })
		drawing.rightClick(true)
		expect(drawing.openMapMenu).not.toHaveBeenCalled()
		expect(drawing.placeAndDispatchAt).not.toHaveBeenCalled()
		expect(drawing.preventDefault).not.toHaveBeenCalled()

		const overZone = setUp({ drawSessionOpen: true }, 'z1')
		overZone.rightClick()
		expect(overZone.openZoneMenu).toHaveBeenCalled()
	})

	it('leaves the background alone for a user who cannot manage', () => {
		const { rightClick, openMapMenu } = setUp({ canManage: false })
		rightClick()
		expect(openMapMenu).not.toHaveBeenCalled()
	})
})
