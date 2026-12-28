import { markerRefKey } from '@/lib/marker-ref-key'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { MapEntityLayers, type MapEntityLayersProps } from './map-entity-layers'
import type { AssetRow, AssetStatusRow, LivePosition } from './operation-map-types'

// While a Calque is being set (or an Objet drawn), the
// Moyens and POI fade; a Moyen in Alerte never does.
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

const STATUS = { id: 's1', code: 'available', label: 'Disponible', color: '#22c55e' }

function position(assetId: string, lon: number): LivePosition {
	const now = new Date().toISOString()
	return {
		assetId,
		operationId: 'op1',
		lat: 48.85,
		lon,
		accuracy: null,
		heading: null,
		speed: null,
		lastCapturedAt: now,
		createdAt: now,
		updatedAt: now,
		places: [],
	}
}

function props(overrides: Partial<MapEntityLayersProps>): MapEntityLayersProps {
	const markers = [position('calm', 2.3), position('alarmed', 2.4)]
	return {
		routeLinesGeoJSON: { features: [] } as unknown as MapEntityLayersProps['routeLinesGeoJSON'],
		poiById: new Map(),
		onAssignPoi: vi.fn(),
		markerClusters: markers.map((marker) => ({
			ids: [markerRefKey('asset', marker.assetId)],
			anchor: { x: 0, y: 0 },
			separationPx: 30,
		})),
		markerById: new Map(markers.map((marker) => [marker.assetId, marker])),
		poiPositionById: new Map(),
		assetById: new Map(
			markers.map((marker) => [
				marker.assetId,
				{ id: marker.assetId, name: marker.assetId, statusId: 's1' } as AssetRow,
			]),
		),
		statusById: new Map([['s1', STATUS as AssetStatusRow]]),
		assetTypeById: new Map(),
		poiTypeById: new Map(),
		selectedAssetIds: new Set(),
		hoveredAssetId: null,
		filteredOutAssetIds: new Set<string>(),
		hoveredPoiId: null,
		setHoveredPoiId: vi.fn(),
		badgesByAsset: new Map(),
		alarmedAssetIds: new Set(['alarmed']),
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
		markers,
		replayCrewByAssetId: {},
		onZoomToGroupExtent: vi.fn(),
		...overrides,
	}
}

function opacityOf(assetId: string): string {
	const marker = screen
		.getAllByTestId('asset-marker')
		.find((element) => element.dataset.assetId === assetId)
	return marker?.style.opacity ?? ''
}

describe('MapEntityLayers — Calque focus', () => {
	it('keeps every Moyen at full opacity outside a Calque session', () => {
		render(
			<I18nextProvider i18n={i18n}>
				<MapEntityLayers {...props({})} />
			</I18nextProvider>,
		)
		expect(opacityOf('calm')).toBe('1')
		expect(opacityOf('alarmed')).toBe('1')
	})

	it('dims the Moyens during a Calque session, but never one in Alerte', () => {
		render(
			<I18nextProvider i18n={i18n}>
				<MapEntityLayers {...props({ dimmed: true })} />
			</I18nextProvider>,
		)
		expect(Number(opacityOf('calm'))).toBeLessThan(1)
		expect(opacityOf('alarmed')).toBe('1')
	})

	it('shows an Alerte raised during the session at full opacity at once', () => {
		const { rerender } = render(
			<I18nextProvider i18n={i18n}>
				<MapEntityLayers {...props({ dimmed: true, alarmedAssetIds: new Set() })} />
			</I18nextProvider>,
		)
		expect(Number(opacityOf('alarmed'))).toBeLessThan(1)
		rerender(
			<I18nextProvider i18n={i18n}>
				<MapEntityLayers {...props({ dimmed: true })} />
			</I18nextProvider>,
		)
		expect(opacityOf('alarmed')).toBe('1')
	})

	it('dims a grouped point unless one of its Moyens is in Alerte', () => {
		const many = Array.from({ length: 9 }, (_, index) => position(`m${index}`, 2.3))
		const cluster = {
			ids: many.map((marker) => markerRefKey('asset', marker.assetId)),
			anchor: { x: 0, y: 0 },
			separationPx: 30,
		}
		const base = {
			dimmed: true,
			markers: many,
			markerById: new Map(many.map((marker) => [marker.assetId, marker])),
			markerClusters: [cluster],
		}
		const { rerender } = render(
			<I18nextProvider i18n={i18n}>
				<MapEntityLayers {...props(base)} />
			</I18nextProvider>,
		)
		expect(screen.getByTestId('marker-cluster-point').className).toContain('opacity-40')
		rerender(
			<I18nextProvider i18n={i18n}>
				<MapEntityLayers {...props({ ...base, alarmedAssetIds: new Set(['m3']) })} />
			</I18nextProvider>,
		)
		expect(screen.getByTestId('marker-cluster-point').className).not.toContain('opacity-40')
	})
})
