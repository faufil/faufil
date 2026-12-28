import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { NO_MARKER_BADGES } from '@/lib/asset-marker-badges'

import { AssetBillboardView, type AssetBillboardViewProps } from './asset-billboard-view'

// No WebGL under JSDOM: <Marker> becomes a div that shows the props MapLibre would get.
vi.mock('react-map-gl/maplibre', () => ({
	Marker: (props: {
		children: ReactNode
		longitude: number
		latitude: number
		anchor?: string
		rotationAlignment?: string
		pitchAlignment?: string
		onClick?: (event: { originalEvent: { stopPropagation: () => void } }) => void
	}) => (
		// biome-ignore lint/a11y/useKeyWithClickEvents: test double of MapLibre's marker element
		<div
			data-testid="map-marker"
			data-lnglat={`${props.longitude},${props.latitude}`}
			data-anchor={props.anchor ?? 'center'}
			data-rotation-alignment={props.rotationAlignment ?? 'auto'}
			data-pitch-alignment={props.pitchAlignment ?? 'auto'}
			onClick={() => props.onClick?.({ originalEvent: { stopPropagation: () => {} } })}
		>
			{props.children}
		</div>
	),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const now = new Date().toISOString()
const BASE: AssetBillboardViewProps = {
	position: {
		assetId: 'a1',
		operationId: 'op1',
		lat: 44.6,
		lon: 5.9,
		accuracy: null,
		heading: 45,
		speed: null,
		lastCapturedAt: now,
		createdAt: now,
		updatedAt: now,
		places: [],
	},
	asset: { id: 'a1', name: 'Moyen 4', organizationId: 'org1' } as AssetBillboardViewProps['asset'],
	status: {
		id: 's1',
		code: 'available',
		label: 'Disponible',
		color: '#7c3aed',
	} as AssetBillboardViewProps['status'],
	assetType: undefined,
	selected: false,
	isPulsing: false,
	canManage: true,
	pendingPosition: undefined,
	onToggleSelect: vi.fn(),
	onOpenAssetMenu: vi.fn(),
	onOpenGroupMenu: vi.fn(),
	onClosePoiMenu: vi.fn(),
	showLabel: true,
	placement: { step: 0, iconOnly: false },
}

function renderView(props: Partial<AssetBillboardViewProps> = {}) {
	return render(
		<I18nextProvider i18n={i18n}>
			<AssetBillboardView {...BASE} {...props} />
		</I18nextProvider>,
	)
}

function groundMarker() {
	return screen
		.getByTestId('asset-billboard-ring')
		.closest('[data-testid="map-marker"]') as HTMLElement
}

describe('AssetBillboardView', () => {
	it('centres the ring on the exact position, flat on the map', () => {
		renderView()
		const ground = groundMarker()
		expect(ground.dataset.lnglat).toBe('5.9,44.6')
		expect(ground.dataset.anchor).toBe('center')
		expect(ground.dataset.pitchAlignment).toBe('map')
		// The ring's box is the marker element, and every circle sits at its centre.
		const svg = ground.querySelector('svg') as SVGElement
		expect(svg.getAttribute('viewBox')).toBe('-10 -10 20 20')
		for (const circle of svg.querySelectorAll('circle')) {
			expect(circle.getAttribute('cx')).toBeNull()
			expect(circle.getAttribute('cy')).toBeNull()
		}
	})

	it('stands the label on a stem whose foot is the same point', () => {
		renderView()
		const label = screen
			.getByTestId('asset-marker')
			.closest('[data-testid="map-marker"]') as HTMLElement
		expect(label.dataset.lnglat).toBe('5.9,44.6')
		expect(label.dataset.anchor).toBe('bottom')
		expect(screen.getByTestId('asset-billboard-stem').parentElement?.className).toContain('w-0')
	})

	it('draws the heading in map coordinates, so it holds when the map turns', () => {
		renderView()
		expect(groundMarker().dataset.rotationAlignment).toBe('map')
		// Bearing never enters: a map turned by 90° still shows 45° from north.
		expect(screen.getByTestId('asset-billboard-heading').getAttribute('transform')).toBe(
			'rotate(45)',
		)
	})

	it('has no arrow without a known heading', () => {
		renderView({ position: { ...BASE.position, heading: null } })
		expect(screen.queryByTestId('asset-billboard-heading')).toBeNull()
	})

	it('dashes the ring and shows the badge for an old position', () => {
		renderView({ badges: { ...NO_MARKER_BADGES, stale: 'warning' } })
		const dashed = groundMarker().querySelectorAll('circle[stroke-dasharray]')
		expect(dashed.length).toBeGreaterThan(0)
		expect(screen.getByTestId('asset-marker-badge-stale')).toBeTruthy()
	})

	it('shrinks to the icon when names are hidden, and shows the name on hover', () => {
		const { rerender } = renderView({ showLabel: false })
		expect(screen.queryByTestId('asset-marker-label')).toBeNull()
		rerender(
			<I18nextProvider i18n={i18n}>
				<AssetBillboardView {...BASE} showLabel={false} hovered />
			</I18nextProvider>,
		)
		expect(screen.getByTestId('asset-marker-label').textContent).toBe('Moyen 4')
	})

	it('keeps only the icon when the layout found no room, even selected', () => {
		renderView({ placement: { step: 4, iconOnly: true }, selected: true })
		expect(screen.queryByTestId('asset-marker-label')).toBeNull()
	})

	it('raises the label by its step', () => {
		renderView({ placement: { step: 2, iconOnly: false } })
		const low = Number.parseFloat(screen.getByTestId('asset-billboard-stem').style.height)
		renderView({ placement: { step: 0, iconOnly: false } })
		const stems = screen.getAllByTestId('asset-billboard-stem')
		expect(low).toBeGreaterThan(Number.parseFloat(stems[1].style.height))
	})

	it('gives the screen reader the name and the badges, as in 2D', () => {
		renderView({ badges: { ...NO_MARKER_BADGES, unread: 2, alarm: 'sos' } })
		const button = screen.getByRole('button')
		expect(button.getAttribute('title')).toBe('Moyen 4')
		expect(button.textContent).toContain('Moyen 4')
		expect(screen.getByLabelText('2 messages non lus')).toBeTruthy()
		expect(screen.getByRole('img', { name: /Alerte/ })).toBeTruthy()
	})

	it('selects on a click on the ring or on the label, never on the stem', () => {
		const onToggleSelect = vi.fn()
		renderView({ onToggleSelect })
		fireEvent.click(screen.getByTestId('asset-billboard-ring'))
		fireEvent.click(screen.getByTestId('asset-marker'))
		expect(onToggleSelect).toHaveBeenCalledTimes(2)
		expect(onToggleSelect).toHaveBeenCalledWith('a1')
		expect(screen.getByTestId('asset-billboard-stem').parentElement?.className).toContain(
			'pointer-events-none',
		)
	})

	it('opens the Moyen menu on a right click on the ring or on the label', () => {
		const onOpenAssetMenu = vi.fn()
		renderView({ onOpenAssetMenu })
		fireEvent.contextMenu(screen.getByTestId('asset-billboard-ring'))
		fireEvent.contextMenu(screen.getByTestId('asset-marker'))
		expect(onOpenAssetMenu).toHaveBeenCalledTimes(2)
	})

	it('draws still-able alarm waves on the ground for a Moyen in Alerte', () => {
		renderView({ alarmed: true })
		const waves = screen.getByTestId('asset-billboard-alarm-waves')
		for (const wave of waves.children) expect(wave.className).toContain('motion-safe:')
	})
})
