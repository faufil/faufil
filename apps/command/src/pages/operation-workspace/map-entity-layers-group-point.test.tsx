import { markerRefKey } from '@/lib/marker-ref-key'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { MapEntityLayers, type MapEntityLayersProps } from './map-entity-layers'
import type { AssetRow, AssetStatusRow, LivePosition } from './operation-map-types'

// non-regression: the acceptance criterion is specifically the branching
// decision this PR introduces (`memberRefs.length > SPIDERFY_CIRCLE_MAX` in
// map-entity-layers.tsx / use-marker-layout.ts) — a pile at or under the threshold keeps
// rendering as individually clickable ring markers, one strictly above it renders as a
// single counted point instead. asset-spiderfy.test.ts only covers the pure ring math,
// and marker-cluster-point-view.test.tsx only covers that component in isolation — neither
// exercises which one a caller actually picks for a given cluster size.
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

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

const STATUS: AssetStatusRow = {
	id: 's1',
	code: 'available',
	label: 'Disponible',
	color: '#22c55e',
} as AssetStatusRow

function makeAsset(id: string): { position: LivePosition; asset: AssetRow } {
	return {
		position: {
			assetId: id,
			operationId: 'op1',
			lat: 48.85,
			lon: 2.35,
			accuracy: null,
			heading: null,
			speed: null,
			lastCapturedAt: new Date().toISOString(),
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
			places: [],
		},
		asset: { id, name: `Alpha ${id}`, organizationId: 'org1' } as AssetRow,
	}
}

// Builds a MapEntityLayers rendering `count` co-located assets as a single cluster, as
// use-marker-layout.ts's groupCollidingMarkers piles them.
function propsForCluster(count: number): MapEntityLayersProps {
	const members = Array.from({ length: count }, (_, i) => makeAsset(`a${i}`))
	const markerById = new Map(members.map(({ position }) => [position.assetId, position]))
	const assetById = new Map(members.map(({ asset }) => [asset.id, asset]))
	const statusById = new Map([[STATUS.id, STATUS]])
	const ids = members.map(({ position }) => markerRefKey('asset', position.assetId))

	return {
		routeLinesGeoJSON: { features: [] } as unknown as MapEntityLayersProps['routeLinesGeoJSON'],
		poiById: new Map(),
		onAssignPoi: vi.fn(),
		markerClusters: [{ ids, anchor: { x: 0, y: 0 }, separationPx: 30 }],
		markerById,
		poiPositionById: new Map(),
		assetById,
		statusById,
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
		markers: members.map(({ position }) => position),
		replayCrewByAssetId: {},
		onZoomToGroupExtent: vi.fn(),
	}
}

describe('MapEntityLayers — group-point threshold', () => {
	it('still renders a 5-member cluster as individually clickable ring markers', () => {
		render(withI18n(<MapEntityLayers {...propsForCluster(5)} />))
		expect(screen.getAllByTestId('asset-marker')).toHaveLength(5)
		expect(screen.queryByTestId('marker-cluster-point')).toBeNull()
	})

	it('renders a cluster above SPIDERFY_CIRCLE_MAX as a single counted point instead', () => {
		render(withI18n(<MapEntityLayers {...propsForCluster(9)} />))
		expect(screen.queryAllByTestId('asset-marker')).toHaveLength(0)
		const point = screen.getByTestId('marker-cluster-point')
		expect(point.textContent).toBe('9')
	})
})
