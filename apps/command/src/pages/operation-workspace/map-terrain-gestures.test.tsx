import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { type ReactNode, type RefObject, createRef } from 'react'
import { I18nextProvider } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapBackgroundMenu, type MapBackgroundMenuProps } from './map-background-menu'
import { MapMarker, MapShown3dContext } from './map-marker'
import { useMapCanvasMenu } from './use-map-canvas-menu'
import { TERRAIN_DRAG_TOAST_ID, useTerrainDragNotice } from './use-terrain-drag-notice'

// No gesture made in 3D writes a coordinate. One test per gesture the issue lists;
// the tools' flattening is in use-map-terrain.test.ts.

const markerProps = vi.hoisted(() => ({ last: {} as Record<string, unknown> }))
vi.mock('react-map-gl/maplibre', () => ({
	Marker: (props: Record<string, unknown> & { children?: ReactNode }) => {
		markerProps.last = props
		return <div>{props.children}</div>
	},
}))
const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => vi.clearAllMocks())

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

function menuProps(shown3d: boolean): MapBackgroundMenuProps {
	return {
		menu: { lat: 44.7, lon: 5.4, x: 10, y: 10 },
		canDispatchHere: true,
		canCreateAssetHere: true,
		canCreatePoiHere: true,
		shown3d,
		onSwitchTo2d: vi.fn(),
		selectedAssetIds: new Set(['a1']),
		placeAndDispatchAt: vi.fn(),
		createAssetAt: vi.fn(),
		createPoiAt: vi.fn(),
		onClose: vi.fn(),
	}
}

describe('right-click on the background', () => {
	it('in 3D offers only « Passer en 2D pour ajouter ici », which places nothing', () => {
		const props = menuProps(true)
		render(withI18n(<MapBackgroundMenu {...props} />))
		expect(screen.queryByText('Créer un moyen ici')).toBeNull()
		expect(screen.queryByText('Créer un POI ici')).toBeNull()
		expect(screen.queryByText('Aller ici')).toBeNull()
		fireEvent.click(screen.getByText('Passer en 2D pour ajouter ici'))
		expect(props.onSwitchTo2d).toHaveBeenCalledOnce()
		expect(props.createAssetAt).not.toHaveBeenCalled()
		expect(props.createPoiAt).not.toHaveBeenCalled()
		expect(props.placeAndDispatchAt).not.toHaveBeenCalled()
	})

	it('in 2D keeps the entries that place something here', () => {
		const props = menuProps(false)
		render(withI18n(<MapBackgroundMenu {...props} />))
		expect(screen.queryByText('Passer en 2D pour ajouter ici')).toBeNull()
		fireEvent.click(screen.getByText('Créer un POI ici'))
		expect(props.createPoiAt).toHaveBeenCalledWith(44.7, 5.4)
	})
})

function fakeCanvas() {
	const handlers = new Set<(event: unknown) => void>()
	const map = {
		queryRenderedFeatures: () => [],
		on: (_: string, handler: (event: unknown) => void) => handlers.add(handler),
		off: (_: string, handler: (event: unknown) => void) => handlers.delete(handler),
	}
	const altRightClick = () => {
		const event = {
			point: { x: 1, y: 1 },
			lngLat: { lat: 44.7, lng: 5.4 },
			originalEvent: { altKey: true, clientX: 1, clientY: 1 },
			preventDefault: vi.fn(),
		}
		for (const handler of handlers) handler(event)
	}
	const mapRef = { current: { getMap: () => map } } as unknown as RefObject<MapRef | null>
	return { mapRef, altRightClick }
}

describe('Alt and right-click with a selection', () => {
	function setup(shown3d: boolean) {
		const canvas = fakeCanvas()
		const placeAndDispatchAt = vi.fn()
		const openMapMenu = vi.fn()
		renderHook(() =>
			useMapCanvasMenu({
				...{ mapRef: canvas.mapRef, mapLoaded: true, zoneById: new Map() },
				...{ canManage: true, drawSessionOpen: false, shown3d },
				...{ selectedAssetIds: new Set(['a1']), placeAndDispatchAt, openZoneMenu: vi.fn() },
				openMapMenu,
			}),
		)
		canvas.altRightClick()
		return { placeAndDispatchAt, openMapMenu }
	}

	it('in 3D opens the menu instead of posing a POI', () => {
		const { placeAndDispatchAt, openMapMenu } = setup(true)
		expect(placeAndDispatchAt).not.toHaveBeenCalled()
		expect(openMapMenu).toHaveBeenCalledOnce()
	})

	it('in 2D still dispatches at once', () => {
		const { placeAndDispatchAt, openMapMenu } = setup(false)
		expect(placeAndDispatchAt).toHaveBeenCalledWith(44.7, 5.4, ['a1'])
		expect(openMapMenu).not.toHaveBeenCalled()
	})
})

describe('dragging a Moyen or a POI', () => {
	function renderMarker(shown3d: boolean, alarmed = false) {
		render(
			<MapShown3dContext.Provider value={shown3d}>
				<MapMarker longitude={5.4} latitude={44.7} draggable alarmed={alarmed} />
			</MapShown3dContext.Provider>,
		)
		return markerProps.last
	}

	it('is impossible in 3D', () => {
		expect(renderMarker(true).draggable).toBe(false)
		expect(renderMarker(false).draggable).toBe(true)
	})

	it('keeps a hidden marker readable, and a Moyen in Alerte fully opaque', () => {
		expect(renderMarker(true).opacityWhenCovered).toBe('0.5')
		expect(renderMarker(true, true).opacityWhenCovered).toBe('1')
	})

	it('tells whoever tries, with a way back to 2D', () => {
		const container = document.createElement('div')
		container.innerHTML = '<button data-testid="poi-marker"><span>pin</span></button>'
		document.body.append(container)
		const containerRef = createRef<HTMLElement>() as { current: HTMLElement | null }
		containerRef.current = container
		const onSwitchTo2d = vi.fn()
		renderHook(() => useTerrainDragNotice({ containerRef, active: true, onSwitchTo2d }), {
			wrapper: ({ children }) => withI18n(children),
		})
		const pin = container.querySelector('span') as HTMLElement
		act(() => {
			pin.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }))
			window.dispatchEvent(new MouseEvent('pointermove', { clientX: 2, clientY: 0 }))
		})
		expect(toast).not.toHaveBeenCalled() // a click, not a drag
		act(() => window.dispatchEvent(new MouseEvent('pointermove', { clientX: 20, clientY: 0 })))
		expect(toast).toHaveBeenCalledWith('Déplacement impossible en 3D', {
			id: TERRAIN_DRAG_TOAST_ID,
			action: { label: 'Passer en 2D', onClick: onSwitchTo2d },
		})
		container.remove()
	})
})
