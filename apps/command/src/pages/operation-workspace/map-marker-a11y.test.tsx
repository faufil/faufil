import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { type ReactNode, forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { AssetMarkerView, type AssetMarkerViewProps } from './asset-marker-view'
import { PlainMarker } from './plain-marker'
import { PoiMarkerView, type PoiMarkerViewProps } from './poi-marker-view'

// Stand-in for react-map-gl's Marker: like MapLibre's `addTo`, its own effect names the
// marker element « Map marker » and makes it a button.
vi.mock('react-map-gl/maplibre', () => ({
	Marker: forwardRef(function Marker({ children }: { children: ReactNode }, ref) {
		const element = useRef<HTMLDivElement>(null)
		useImperativeHandle(
			ref,
			() => ({ getElement: () => element.current, setOpacity: () => {} }),
			[],
		)
		useEffect(() => {
			element.current?.setAttribute('role', 'button')
			element.current?.setAttribute('aria-label', 'Map marker')
		}, [])
		return (
			<div ref={element} data-testid="marker-element">
				{children}
			</div>
		)
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const POI_PROPS: PoiMarkerViewProps = {
	poi: {
		id: 'p1',
		name: 'Poste de secours',
		lat: 44.8,
		lon: 5.4,
		dangerous: false,
	} as PoiMarkerViewProps['poi'],
	poiType: {
		id: 't1',
		name: 'Poste',
		icon: 'MapPin',
		color: '#2563eb',
	} as PoiMarkerViewProps['poiType'],
	canManage: true,
	pendingPosition: undefined,
	onDragEnd: vi.fn(),
	onOpenPoiMenu: vi.fn(),
	onCloseAssetMenus: vi.fn(),
	selectedAssetIds: new Set(),
	assignSelectionToPoi: vi.fn(),
	showLabel: false,
}

const ASSET_PROPS: AssetMarkerViewProps = {
	position: {
		assetId: 'a1',
		operationId: 'op1',
		lat: 44.8,
		lon: 5.4,
		accuracy: null,
		heading: null,
		speed: null,
		lastCapturedAt: new Date().toISOString(),
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		places: [],
	},
	asset: { id: 'a1', name: 'Alpha 2', organizationId: 'org1' } as AssetMarkerViewProps['asset'],
	status: undefined,
	assetType: { id: 't2', name: 'VTT', icon: 'Bike' } as AssetMarkerViewProps['assetType'],
	selected: false,
	isPulsing: false,
	canManage: true,
	pendingPosition: undefined,
	onToggleSelect: vi.fn(),
	onDragEnd: vi.fn(),
	onOpenAssetMenu: vi.fn(),
	onOpenGroupMenu: vi.fn(),
	onClosePoiMenu: vi.fn(),
	showLabel: false,
	cameraBearing: 0,
}

// A marker is one button, named by what it shows and its Type.
describe('map markers for a screen reader', () => {
	it('drops the role and name MapLibre gives the marker element', () => {
		render(
			<PlainMarker longitude={5} latitude={44}>
				<button type="button">Poste</button>
			</PlainMarker>,
		)
		const element = screen.getByTestId('marker-element')
		expect(element.getAttribute('role')).toBeNull()
		expect(element.getAttribute('aria-label')).toBeNull()
	})

	it('names a POI marker by the POI and its Type', () => {
		render(<PoiMarkerView {...POI_PROPS} />)
		expect(screen.getAllByRole('button')).toHaveLength(1)
		expect(screen.getByRole('button', { name: 'Poste de secours, Poste' })).toBeTruthy()
	})

	it('names a Moyen marker by the Moyen and its Type', () => {
		render(
			<I18nextProvider i18n={i18n}>
				<AssetMarkerView {...ASSET_PROPS} />
			</I18nextProvider>,
		)
		expect(screen.getAllByRole('button')).toHaveLength(1)
		expect(screen.getByRole('button', { name: 'Alpha 2, VTT' })).toBeTruthy()
	})
})
