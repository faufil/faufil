import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { loadCrewDisplay, setCrewDisplay } from '@/lib/crew-display-preference'

import { CrewDisplayToggle } from './crew-display-toggle'
import { CrewShapeLayer, type CrewShapeLayerProps, centerOnAsset } from './crew-shape-layer'
import type { LivePosition } from './operation-map-types'
import { useAssetMarkerName } from './use-asset-marker-name'

// On the map. MapLibre needs WebGL, absent under JSDOM: its Source and
// Marker become plain elements.
vi.mock('react-map-gl/maplibre', () => ({
	Source: ({ id, data }: { id: string; data: { features: unknown[] } }) => (
		<div data-testid={id} data-count={data.features.length} />
	),
	Layer: () => null,
	Marker: ({
		children,
		onClick,
	}: {
		children: ReactNode
		onClick?: (event: { originalEvent: { stopPropagation: () => void } }) => void
	}) => (
		// biome-ignore lint/a11y/useKeyWithClickEvents: test stand-in for MapLibre's Marker
		<div onClick={() => onClick?.({ originalEvent: { stopPropagation: () => {} } })}>
			{children}
		</div>
	),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	window.localStorage.clear()
})

const NOW = new Date().toISOString()
const SIX_MINUTES_AGO = new Date(Date.now() - 6 * 60_000).toISOString()

function place(
	name: string,
	lat: number,
	options: { muted?: boolean; kind?: 'user' | 'tracker' } = {},
) {
	return {
		key: `user:${name}`,
		kind: options.kind ?? ('user' as const),
		name,
		lat,
		lon: 5.37,
		capturedAt: options.muted ? SIX_MINUTES_AGO : NOW,
		muted: options.muted ?? false,
	}
}

function position(assetId: string, places: LivePosition['places']): LivePosition {
	return {
		assetId,
		operationId: 'op1',
		lat: 44.75,
		lon: 5.37,
		accuracy: 10,
		heading: null,
		speed: null,
		lastCapturedAt: NOW,
		createdAt: NOW,
		updatedAt: NOW,
		places,
	} as unknown as LivePosition
}

const DISPERSED = position('vl2', [
	place('Léa Martin', 44.75),
	place('Tom Roux', 44.76, { muted: true }),
	place('Jean Blanc', 44.77),
])
const GATHERED = position('vl1', [])

function renderLayer(overrides: Partial<CrewShapeLayerProps> = {}) {
	const props: CrewShapeLayerProps = {
		replayActive: false,
		positions: { vl1: GATHERED, vl2: DISPERSED },
		assetColors: new Map([['vl2', '#7c3aed']]),
		selectedAssetIds: new Set(),
		hoveredAssetId: null,
		alarmedAssetIds: new Set(),
		filteredOutAssetIds: new Set(),
		dimmed: false,
		onToggleSelect: vi.fn(),
		...overrides,
	}
	render(
		<I18nextProvider i18n={i18n}>
			<CrewShapeLayer {...props} />
		</I18nextProvider>,
	)
	return props
}

describe('CrewShapeLayer', () => {
	it('draws one shape and a round per person, with initials and full name on hover', () => {
		renderLayer()
		expect(screen.getByTestId('crew-shapes-source').dataset.count).toBe('1')
		const rounds = screen.getAllByTestId('crew-place')
		expect(rounds.map((round) => round.textContent)).toEqual(['LM', 'TR', 'JB'])
		expect(rounds[0]?.getAttribute('title')).toBe('Léa Martin')
	})

	it('dashes a muted person and says when they were last seen', () => {
		renderLayer()
		const [, muted] = screen.getAllByTestId('crew-place')
		expect(muted?.className).toContain('border-dashed')
		expect(screen.getByText('Vu il y a 6 min')).toBeTruthy()
	})

	it('keeps a muted round on its place, the « Vu il y a… » beside it out of the flow', () => {
		// The Marker centres its whole content on the place: a bubble in the flow would push
		// the round aside, off the corner of the shape.
		renderLayer()
		const bubble = screen.getByText('Vu il y a 6 min')
		expect(bubble.className).toContain('absolute')
		expect(bubble.className).toContain('left-full')
	})

	it('shows an icon, not initials, for a Tracker', () => {
		renderLayer({
			positions: {
				vl2: position('vl2', [
					place('Balise 4', 44.75, { kind: 'tracker' }),
					place('Léa Martin', 44.76),
				]),
			},
		})
		expect(screen.getAllByTestId('crew-place').map((round) => round.textContent)).toEqual([
			'',
			'LM',
		])
	})

	it('selects the Moyen on a click on a round', () => {
		const props = renderLayer()
		fireEvent.click(screen.getAllByTestId('crew-place')[0] as HTMLElement)
		expect(props.onToggleSelect).toHaveBeenCalledWith('vl2')
	})

	it('fades with its Moyen when another one is selected', () => {
		renderLayer({ selectedAssetIds: new Set(['vl1']) })
		const round = screen.getAllByTestId('crew-place')[0]
		expect(round?.parentElement?.style.opacity).toBe('0.4')
	})

	it('draws nothing in « Point », and again on going back to « Forme »', () => {
		setCrewDisplay('point')
		renderLayer()
		expect(screen.queryByTestId('crew-shapes-source')).toBeNull()
		act(() => setCrewDisplay('shape'))
		expect(screen.getByTestId('crew-shapes-source')).toBeTruthy()
	})

	it('draws nothing in the Rejeu', () => {
		renderLayer({ replayActive: true })
		expect(screen.queryByTestId('crew-place')).toBeNull()
	})
})

describe('CrewDisplayToggle', () => {
	it('starts on « Forme » and keeps « Point » for the next visit', () => {
		render(
			<I18nextProvider i18n={i18n}>
				<CrewDisplayToggle />
			</I18nextProvider>,
		)
		expect(screen.getByTestId('crew-display-shape').getAttribute('aria-pressed')).toBe('true')
		fireEvent.click(screen.getByTestId('crew-display-point'))
		expect(screen.getByTestId('crew-display-point').getAttribute('aria-pressed')).toBe('true')
		expect(loadCrewDisplay(window.localStorage)).toBe('point')
	})
})

describe('useAssetMarkerName', () => {
	function Label({ position: shown }: { position: LivePosition }) {
		const markerName = useAssetMarkerName()
		return <span data-testid="label">{markerName('VL 2', shown)}</span>
	}

	it('adds « dispersé » in « Point » only, and only to a dispersed Moyen', () => {
		setCrewDisplay('point')
		const { rerender } = render(
			<I18nextProvider i18n={i18n}>
				<Label position={DISPERSED} />
			</I18nextProvider>,
		)
		expect(screen.getByTestId('label').textContent).toBe('VL 2 · dispersé')
		rerender(
			<I18nextProvider i18n={i18n}>
				<Label position={GATHERED} />
			</I18nextProvider>,
		)
		expect(screen.getByTestId('label').textContent).toBe('VL 2')
		act(() => setCrewDisplay('shape'))
		rerender(
			<I18nextProvider i18n={i18n}>
				<Label position={DISPERSED} />
			</I18nextProvider>,
		)
		expect(screen.getByTestId('label').textContent).toBe('VL 2')
	})
})

describe('centerOnAsset', () => {
	const map = () => ({ fitBounds: vi.fn(), flyTo: vi.fn() })

	it('frames every place of a dispersed crew in « Forme »', () => {
		const target = map()
		centerOnAsset(target as never, DISPERSED)
		expect(target.fitBounds).toHaveBeenCalledWith(
			[
				[5.37, 44.75],
				[5.37, 44.77],
			],
			expect.objectContaining({ maxZoom: 14 }),
		)
		expect(target.flyTo).not.toHaveBeenCalled()
	})

	it('flies to the centre in « Point » and for a gathered crew', () => {
		setCrewDisplay('point')
		const pointMap = map()
		centerOnAsset(pointMap as never, DISPERSED)
		expect(pointMap.flyTo).toHaveBeenCalled()
		setCrewDisplay('shape')
		const gatheredMap = map()
		centerOnAsset(gatheredMap as never, GATHERED)
		expect(gatheredMap.flyTo).toHaveBeenCalled()
	})
})
