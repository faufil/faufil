import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { AssetMarkerViewProps } from './asset-marker-view'
import { AssetMarkerView } from './asset-marker-view'

// react-map-gl's <Marker> reads a MapLibre GL JS instance off React context
// (`useMap()`) that only a real <Map> provides — no WebGL canvas exists under
// JSDOM to mount one. Stubbed to a plain positioned <div>, same boundary every
// other consumer of this component already crosses (maplibre-gl itself, not our
// own code) — everything under test here is AssetMarkerView's own JSX.
vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const BASE_PROPS: AssetMarkerViewProps = {
	position: {
		assetId: 'a1',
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
	asset: { id: 'a1', name: 'Alpha 2', organizationId: 'org1' } as AssetMarkerViewProps['asset'],
	status: {
		id: 's1',
		code: 'available',
		label: 'Disponible',
		color: '#22c55e',
	} as AssetMarkerViewProps['status'],
	assetType: undefined,
	selected: false,
	isPulsing: false,
	canManage: true,
	pendingPosition: undefined,
	onToggleSelect: vi.fn(),
	onDragEnd: vi.fn(),
	onOpenAssetMenu: vi.fn(),
	onOpenGroupMenu: vi.fn(),
	onClosePoiMenu: vi.fn(),
	showLabel: true,
	cameraBearing: 0,
	labelPlacement: { dx: 0, dy: 12, side: 'bottom' },
}

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

describe('AssetMarkerView', () => {
	it('renders the label carrying the Asset name', () => {
		render(withI18n(<AssetMarkerView {...BASE_PROPS} />))
		expect(screen.getByTestId('asset-marker-label').textContent).toBe('Alpha 2')
	})

	it("uses the Asset Status color to fill the marker's circle variant", () => {
		render(withI18n(<AssetMarkerView {...BASE_PROPS} />))
		const marker = screen.getByTestId('asset-marker')
		// heading === null resolves to the circle shape (assetMarkerOrientation), the
		// fill color is applied to that inner span's style, not the button itself.
		const filled = marker.querySelector('span[style*="background-color"]') as HTMLElement | null
		expect(filled?.style.backgroundColor).toBe('rgb(34, 197, 94)')
	})

	it('dims the marker (opacity) when attenuated', () => {
		render(withI18n(<AssetMarkerView {...BASE_PROPS} attenuated={true} />))
		const marker = screen.getByTestId('asset-marker')
		expect(marker.style.opacity).not.toBe('1')
	})

	it('does not dim the marker when not attenuated', () => {
		render(withI18n(<AssetMarkerView {...BASE_PROPS} attenuated={false} />))
		const marker = screen.getByTestId('asset-marker')
		expect(marker.style.opacity).toBe('1')
	})

	// A phone/browser a version behind can receive an Asset Type whose
	// icon key this build's @faufil/domain ICON_NAMES doesn't recognize yet
	// (ICON_COMPONENTS[icon] then resolves to undefined). Regression guard for
	// the fix: render must fall back to the Truck default instead of crashing
	// on an undefined component.
	it('falls back to the default Truck icon for an unrecognized icon key, instead of crashing', () => {
		const assetType = {
			id: 'at1',
			icon: 'SomeFutureIcon',
		} as unknown as AssetMarkerViewProps['assetType']
		expect(() =>
			render(withI18n(<AssetMarkerView {...BASE_PROPS} assetType={assetType} />)),
		).not.toThrow()
		expect(screen.getByTestId('asset-marker')).toBeTruthy()
	})

	it('skips the live staleness styling while replaying a past instant', () => {
		// A stale `lastCapturedAt` (hours old) would normally trigger the
		// "perdu de vue" pulse; `replay: true` short-circuits getPresenceTier to
		// 'live' regardless, since a replayed marker is a snapshot, not a freshness
		// signal.
		const stalePosition = {
			...BASE_PROPS.position,
			lastCapturedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
		}
		render(withI18n(<AssetMarkerView {...BASE_PROPS} position={stalePosition} replay={true} />))
		const marker = screen.getByTestId('asset-marker')
		expect(marker.querySelector('.pulse-ring')).toBeNull()
	})
})
