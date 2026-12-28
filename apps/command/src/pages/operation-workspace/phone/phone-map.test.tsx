import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapContextMenu, MapContextMenuItem } from '../map-context-menu'
import { MapPoiMenu } from '../map-poi-menu'
import { isTurnedOrTilted } from './phone-compass'
import { PhoneMapControls } from './phone-map-controls'
import { PhoneMapSearch, PhoneSearchButton } from './phone-map-search'
import { useLayoutMapDisplayPreferences } from './use-layout-map-display-preferences'

// The map on a phone: menus at the bottom, three round buttons, the search over
// the whole screen, the POI names off by default.

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))
vi.mock('../map-layers-count', () => ({
	useShownLayerCount: () => 2,
	LayersCountBadge: ({ count }: { count: number }) => <span>{count}</span>,
}))
vi.mock('../map-layers-tree-section', () => ({
	MapLayersTreeSection: () => <div data-testid="layers-tree" />,
}))
vi.mock('../position-estimate-toggle', () => ({ PositionEstimateToggle: () => null }))
vi.mock('../crew-display-toggle', () => ({ CrewDisplayToggle: () => null }))
const revealMap = vi.fn()
vi.mock('../workspace-context', () => ({
	useOptionalOperationWorkspace: () => ({ phoneSheet: { revealMap } }),
}))
// The bar itself (geocoder, keyboard) has its own tests: here, a result to pick.
vi.mock('../map-search-bar', () => ({
	MapSearchBar: (props: { onFlyTo: (lat: number, lon: number) => void }) => (
		<button type="button" onClick={() => props.onFlyTo(44.7, 5.4)}>
			<input aria-label="query" />
			pick
		</button>
	),
}))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
})

const original = window.matchMedia
function setPhone(phone: boolean) {
	window.matchMedia = ((query: string) => ({
		matches: !phone,
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
	})) as unknown as typeof window.matchMedia
}
beforeEach(() => {
	setPhone(true)
	localStorage.clear()
	toast.mockReset()
	revealMap.mockReset()
})
afterEach(() => {
	window.matchMedia = original
	vi.unstubAllGlobals()
})

const wrap = (node: ReactNode) => render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>)

describe('the map menus on a phone', () => {
	it('rise from the bottom of the screen, with what they act on', () => {
		wrap(
			<MapContextMenu testId="menu" x={200} y={300} summary={<p>Citerne</p>}>
				<MapContextMenuItem onClick={() => {}}>Centrer</MapContextMenuItem>
			</MapContextMenu>,
		)
		const menu = screen.getByTestId('menu')
		expect(menu.className).toContain('bottom-0')
		expect(menu.style.left).toBe('')
		expect(screen.getByText('Citerne')).toBeTruthy()
	})

	it('stay at the click, without the summary, on the desktop', () => {
		setPhone(false)
		wrap(
			<MapContextMenu testId="menu" x={200} y={300} summary={<p>Citerne</p>}>
				<MapContextMenuItem onClick={() => {}}>Centrer</MapContextMenuItem>
			</MapContextMenu>,
		)
		expect(screen.getByTestId('menu').style.left).toBe('200px')
		expect(screen.queryByText('Citerne')).toBeNull()
	})

	it('give a POI its name, its Type and every entry of the right click', () => {
		const poi = {
			id: 'poi-1',
			name: 'Citerne de Laval',
			poiTypeId: 'type-1',
			dangerous: true,
			temporary: false,
			lat: 44.7,
			lon: 5.4,
		}
		wrap(
			<MapPoiMenu
				menu={{ poi: poi as never, x: 0, y: 0 }}
				mapRef={{ current: null }}
				canManage
				selectedAssetIds={new Set(['asset-1'])}
				poiTypes={[{ id: 'type-1', name: 'Citerne', icon: 'Droplet', color: '#00f' } as never]}
				closePoiMenu={() => {}}
				onEditPoi={() => {}}
				onDeletePoi={() => {}}
				onAssignPoi={() => {}}
				assignSelectionToPoi={() => {}}
				updatePoi={{ mutate: () => {} }}
			/>,
		)
		const summary = screen.getByTestId('poi-menu-summary')
		expect(summary.textContent).toContain('Citerne de Laval')
		expect(summary.textContent).toContain('Citerne · Dangereux')
		const entries = screen.getAllByRole('button').map((button) => button.textContent)
		expect(entries).toEqual([
			'Centrer sur la carte',
			'Modifier',
			'Aller ici',
			'Marquer comme non dangereux',
			'Assigner un Moyen',
			'Supprimer',
		])
	})
})

describe('the round buttons over the map', () => {
	const flyTo = vi.fn()
	const mapRef = { current: { flyTo, getZoom: () => 10 } as unknown as MapRef }
	const settings = {
		mapStyleId: 'streets',
		setMapStyleId: vi.fn(),
		trailSmoothingStepMinutes: 0,
		setTrailSmoothingStepMinutes: vi.fn(),
		showAssetLabels: true,
		setShowAssetLabels: vi.fn(),
		trailWindowMinutes: 30,
		setTrailWindowMinutes: vi.fn(),
		showPoiLabels: false,
		setShowPoiLabels: vi.fn(),
		terrain: { available: false },
	} as never
	const renderControls = () =>
		wrap(
			<PhoneMapControls mapRef={mapRef} bottomInset={300} operationId="op-1" settings={settings} />,
		)

	beforeEach(() => flyTo.mockReset())

	it('sit just above the panel', () => {
		renderControls()
		expect(screen.getByTestId('phone-map-controls').style.bottom).toBe('312px')
	})

	it('open the settings in a panel, where the POI names are a phone choice', () => {
		renderControls()
		fireEvent.click(screen.getByRole('button', { name: 'Réglages carte' }))
		const panel = screen.getByTestId('phone-map-panel')
		const poiNames = screen.getByRole('checkbox', { name: 'Afficher les noms des POI' })
		expect(panel.contains(poiNames)).toBe(true)
		fireEvent.click(poiNames)
		expect(localStorage.getItem('faufil-map-show-poi-labels-phone')).toBe('true')
		expect(localStorage.getItem('faufil-map-show-poi-labels')).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
		expect(screen.queryByTestId('phone-map-panel')).toBeNull()
	})

	it('open the Calques shown in a panel', () => {
		renderControls()
		fireEvent.click(screen.getByRole('button', { name: /Calques/ }))
		expect(screen.getByTestId('layers-tree')).toBeTruthy()
	})

	it('center the map on the phone, sending nothing', () => {
		const getCurrentPosition = vi.fn((ok: PositionCallback) =>
			ok({ coords: { latitude: 44.7, longitude: 5.4 } } as GeolocationPosition),
		)
		vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
		renderControls()
		fireEvent.click(screen.getByRole('button', { name: 'Centrer sur ma position' }))
		expect(flyTo).toHaveBeenCalledWith({ center: [5.4, 44.7], zoom: 14 })
	})

	it('say so in a few words when the position is refused, the map left as it was', () => {
		const getCurrentPosition = vi.fn((_ok: PositionCallback, fail: PositionErrorCallback) =>
			fail({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError),
		)
		vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
		renderControls()
		fireEvent.click(screen.getByRole('button', { name: 'Centrer sur ma position' }))
		expect(toast).toHaveBeenCalledWith('Autorisez la position dans le navigateur.')
		expect(flyTo).not.toHaveBeenCalled()
	})
})

describe('the compass', () => {
	it('shows only once the map is turned or tilted', () => {
		expect(isTurnedOrTilted(0, 0)).toBe(false)
		expect(isTurnedOrTilted(360, 0.2)).toBe(false)
		expect(isTurnedOrTilted(-12, 0)).toBe(true)
		expect(isTurnedOrTilted(0, 30)).toBe(true)
	})
})

describe('the POI names', () => {
	it('are hidden by default on a phone, shown on the desktop', () => {
		expect(
			renderHook(() => useLayoutMapDisplayPreferences(true)).result.current.showPoiLabels,
		).toBe(false)
		expect(
			renderHook(() => useLayoutMapDisplayPreferences(false)).result.current.showPoiLabels,
		).toBe(true)
	})
})

describe('the search over the whole screen', () => {
	const onFlyTo = vi.fn()
	const props = {
		operationId: 'op-1',
		moyens: [],
		pois: [],
		canAddPoi: false,
		getFocus: () => undefined,
		onFlyTo,
		onSelectMoyen: () => {},
		onSelectPoi: () => {},
		onAddPlaceAsPoi: () => {},
	}

	it('has no magnifier where no map can be searched', () => {
		wrap(<PhoneSearchButton />)
		expect(screen.queryByRole('button', { name: 'Rechercher sur la carte' })).toBeNull()
	})

	it('opens from the header, then a result closes it and frames the map', () => {
		wrap(
			<>
				<PhoneSearchButton />
				<PhoneMapSearch {...props} />
			</>,
		)
		expect(screen.queryByTestId('phone-map-search')).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'Rechercher sur la carte' }))
		expect(screen.getByTestId('phone-map-search')).toBeTruthy()
		act(() => fireEvent.click(screen.getByText('pick')))
		expect(screen.queryByTestId('phone-map-search')).toBeNull()
		expect(onFlyTo).toHaveBeenCalledWith(44.7, 5.4)
		expect(revealMap).toHaveBeenCalled()
	})
})
