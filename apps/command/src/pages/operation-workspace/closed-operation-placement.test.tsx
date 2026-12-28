import { markerRefKey } from '@/lib/marker-ref-key'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import type { ComponentProps, ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { AssetRowItemProps } from './asset-row-item'
import { renderRow } from './asset-row-test-utils'
import { MapContextMenusPanel } from './map-context-menus-panel'
import { MapEntityLayers, type MapEntityLayersProps } from './map-entity-layers'
import type { AssetRow, AssetStatusRow, LivePosition } from './operation-map-types'

// A closed Operation refuses manual positions (`position.setManualPosition`), so the
// App Coordination offers no way to move a Moyen: no drag on the map, no « Placer sur la
// carte » in the list, no « Créer un moyen ici ». POIs and Zones stay editable.
vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
	Popup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function withI18n(node: ReactNode) {
	return <I18nextProvider i18n={i18n}>{node}</I18nextProvider>
}

const NOW = new Date().toISOString()
const MARKER: LivePosition = {
	assetId: 'a1',
	operationId: 'op1',
	lat: 48.85,
	lon: 2.35,
	accuracy: null,
	heading: null,
	speed: null,
	lastCapturedAt: NOW,
	createdAt: NOW,
	updatedAt: NOW,
	places: [],
}

function layerProps(operationClosed: boolean): MapEntityLayersProps {
	return {
		routeLinesGeoJSON: { features: [] } as unknown as MapEntityLayersProps['routeLinesGeoJSON'],
		poiById: new Map(),
		onAssignPoi: vi.fn(),
		markerClusters: [
			{ ids: [markerRefKey('asset', 'a1')], anchor: { x: 0, y: 0 }, separationPx: 30 },
		],
		markerById: new Map([['a1', MARKER]]),
		poiPositionById: new Map(),
		assetById: new Map([['a1', { id: 'a1', name: 'VTT 1', statusId: 's1' } as AssetRow]]),
		statusById: new Map([['s1', { id: 's1', label: 'Disponible' } as AssetStatusRow]]),
		assetTypeById: new Map(),
		poiTypeById: new Map(),
		selectedAssetIds: new Set(),
		hoveredAssetId: null,
		filteredOutAssetIds: new Set<string>(),
		hoveredPoiId: null,
		setHoveredPoiId: vi.fn(),
		badgesByAsset: new Map(),
		alarmedAssetIds: new Set(),
		locatePulseId: null,
		canManage: true,
		operationClosed,
		assetDrag: { pending: null, handleDragEnd: vi.fn() },
		poiDrag: { pending: null, handleDragEnd: vi.fn() },
		onHoverAsset: vi.fn(),
		onToggleSelect: vi.fn(),
		openAssetMenu: vi.fn(),
		openGroupMenu: vi.fn(),
		openPoiMenu: vi.fn(),
		closePoiMenu: vi.fn(),
		closeAssetMenus: vi.fn(),
		assignSelectionToPoi: vi.fn(),
		showAssetLabels: true,
		showPoiLabels: true,
		replayActive: false,
		cameraBearing: 0,
		markerLabelPlacements: new Map(),
		markers: [MARKER],
		replayCrewByAssetId: {},
		onZoomToGroupExtent: vi.fn(),
	}
}

type MenusPanelProps = ComponentProps<typeof MapContextMenusPanel>

function menusPanelProps(operationClosed: boolean): MenusPanelProps {
	return {
		onSetTrailAssetId: vi.fn(),
		closePoiMenu: vi.fn(),
		closeAssetMenu: vi.fn(),
		closeGroupMenu: vi.fn(),
		closeZoneMenu: vi.fn(),
		closeMapMenu: vi.fn(),
		onEditPoi: vi.fn(),
		onDeletePoi: vi.fn(),
		onAssignPoi: vi.fn(),
		assignSelectionToPoi: vi.fn(),
		placeAndDispatchAt: vi.fn(),
		onEditAsset: vi.fn(),
		onDeleteAsset: vi.fn(),
		onDeleteAssets: vi.fn(),
		onAssignPoiToAsset: vi.fn(),
		onAssignPoiToSelection: vi.fn(),
		onOpenMessageThread: vi.fn(),
		onDeleteZone: vi.fn(),
		setEditingZoneId: vi.fn(),
		createAssetAt: vi.fn(),
		createPoiAt: vi.fn(),
		onSwitchTo2d: vi.fn(),
		menus: {
			poi: null,
			asset: null,
			group: null,
			zone: null,
			map: { lat: 44.7, lon: 5.4, x: 0, y: 0 },
		},
		mapRef: { current: null },
		canManage: true,
		operationClosed,
		isReadOnlyViewer: false,
		selectedAssetIds: new Set(),
		assetById: new Map(),
		trailAssetId: null,
		myMessageIdentity: null,
		organizationId: 'org1',
		statuses: [{ id: 's1' } as AssetStatusRow],
		assetTypes: [{ id: 't1' }] as MenusPanelProps['assetTypes'],
		poiTypes: [{ id: 'p1' }] as MenusPanelProps['poiTypes'],
		updatePoi: { mutate: vi.fn() },
		setZoneStatus: { mutate: vi.fn() },
		shown3d: false,
	}
}

describe('a closed Operation moves no Moyen by hand', () => {
	it('keeps a Moyen draggable on the map while the Operation is open', () => {
		render(withI18n(<MapEntityLayers {...layerProps(false)} />))
		expect(screen.getByTestId('asset-marker').className).toContain('cursor-grab')
	})

	it('stops the drag on the map once the Operation is closed', () => {
		render(withI18n(<MapEntityLayers {...layerProps(true)} />))
		const marker = screen.getByTestId('asset-marker')
		expect(marker.className).not.toContain('cursor-grab')
		expect(marker.className).toContain('cursor-pointer')
	})

	it('drops « Placer sur la carte » from the list for a Moyen with no position', () => {
		renderRow({ isReadOnlyViewer: false, canManage: true, position: undefined, onPlaceOnMap: null })
		expect(screen.queryByRole('button', { name: 'workspace.equipes.placeOnMap' })).toBeNull()
	})

	it('keeps « Localiser » for a Moyen that already has a position', () => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			position: { lastCapturedAt: NOW } as AssetRowItemProps['asset']['position'],
			onPlaceOnMap: null,
		})
		expect(screen.getByRole('button', { name: 'workspace.equipes.locate' })).toBeTruthy()
	})

	it('drops « Créer un moyen ici » from the map menu, and keeps « Créer un POI ici »', () => {
		render(withI18n(<MapContextMenusPanel {...menusPanelProps(true)} />))
		expect(screen.queryByText('Créer un moyen ici')).toBeNull()
		expect(screen.getByText('Créer un POI ici')).toBeTruthy()
	})

	it('offers « Créer un moyen ici » while the Operation is open', () => {
		render(withI18n(<MapContextMenusPanel {...menusPanelProps(false)} />))
		expect(screen.getByText('Créer un moyen ici')).toBeTruthy()
	})
})
