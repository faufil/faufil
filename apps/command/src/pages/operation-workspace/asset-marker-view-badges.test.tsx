import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { type AssetMarkerBadges, NO_MARKER_BADGES } from '@/lib/asset-marker-badges'

import { AssetMarkerView, type AssetMarkerViewProps } from './asset-marker-view'

// Same boundary mock as asset-marker-view.test.tsx: no WebGL map under JSDOM.
vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const now = new Date().toISOString()
const PROPS: AssetMarkerViewProps = {
	position: {
		assetId: 'a1',
		operationId: 'op1',
		lat: 48.85,
		lon: 2.35,
		accuracy: null,
		heading: null,
		speed: null,
		lastCapturedAt: now,
		createdAt: now,
		updatedAt: now,
		places: [],
	},
	asset: { id: 'a1', name: 'Binôme A1 — Claire et Malik' } as AssetMarkerViewProps['asset'],
	status: { id: 's1', code: 'en_route', color: '#1d4ed8' } as AssetMarkerViewProps['status'],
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

function renderMarker(overrides: Partial<AssetMarkerViewProps> = {}) {
	return render(
		<I18nextProvider i18n={i18n}>
			<AssetMarkerView {...PROPS} {...overrides} />
		</I18nextProvider>,
	)
}

const badges = (overrides: Partial<AssetMarkerBadges>): AssetMarkerBadges => ({
	...NO_MARKER_BADGES,
	...overrides,
})

describe('AssetMarkerView label', () => {
	it('cuts a long name at 20 characters and keeps the full one as the tooltip', () => {
		renderMarker()
		expect(screen.getByTestId('asset-marker-label').textContent).toBe('Binôme A1 — Claire e…')
		expect(screen.getByTestId('asset-marker').getAttribute('title')).toBe(
			'Binôme A1 — Claire et Malik',
		)
	})

	it('outlines the label in the status colour', () => {
		renderMarker()
		expect(screen.getByTestId('asset-marker-label').style.borderColor).toBe('rgb(29, 78, 216)')
	})
})

describe('AssetMarkerView badges', () => {
	it('shows no badge by default', () => {
		renderMarker()
		expect(screen.queryByTestId('asset-marker-badge-unread')).toBeNull()
		expect(screen.queryByTestId('asset-marker-badge-stale')).toBeNull()
		expect(screen.queryByTestId('asset-marker-badge-solo')).toBeNull()
		expect(screen.queryByTestId('asset-marker-badge-alarm')).toBeNull()
	})

	it('shows the unread count top left, capped at 99+', () => {
		const { unmount } = renderMarker({ badges: badges({ unread: 2 }) })
		const unread = screen.getByTestId('asset-marker-badge-unread')
		expect(unread.textContent).toBe('2')
		expect(unread.getAttribute('aria-label')).toBe('2 messages non lus')
		unmount()
		renderMarker({ badges: badges({ unread: 140 }) })
		expect(screen.getByTestId('asset-marker-badge-unread').textContent).toBe('99+')
	})

	it.each(['warning', 'danger'] as const)('shows a %s stale-position badge', (stale) => {
		renderMarker({ badges: badges({ stale }) })
		expect(screen.getByTestId('asset-marker-badge-stale').dataset.tone).toBe(stale)
	})

	it.each(['ok', 'grace'] as const)('shows the Sortie en solo badge (%s)', (solo) => {
		renderMarker({ badges: badges({ solo }) })
		expect(screen.getByTestId('asset-marker-badge-solo').dataset.state).toBe(solo)
	})

	it('dims the badges with the marker', () => {
		renderMarker({
			badges: badges({ unread: 1, stale: 'danger', alarm: 'sos' }),
			attenuated: true,
		})
		const marker = screen.getByTestId('asset-marker')
		expect(marker.style.opacity).not.toBe('1')
		expect(marker.contains(screen.getByTestId('asset-marker-badge-alarm'))).toBe(true)
	})
})
