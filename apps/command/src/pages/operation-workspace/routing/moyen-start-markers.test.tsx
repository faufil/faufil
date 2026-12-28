import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

// One degree is 1000 px, north up: enough to place a number just above a Moyen.
const map = {
	project: ([lon, lat]: [number, number]) => ({ x: lon * 1000, y: -lat * 1000 }),
	getZoom: () => 14,
	on: vi.fn(),
	off: vi.fn(),
}
vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({ children }: { children: ReactNode }) => <>{children}</>,
	useMap: () => ({ current: map }),
}))

const { MoyenStartMarkers } = await import('./moyen-start-markers')

const card = (assetId: string, assetName: string, lat: number) => ({
	assetId,
	assetName,
	durationSeconds: null,
	points: [{ key: 'p', poiId: 'p', name: 'POI', position: { lat, lon: 5 } }],
})

function renderMarkers(numberLat: number) {
	render(
		<MoyenStartMarkers
			cards={[card('a1', 'Patrouille Romeyer', numberLat)] as never}
			starts={new Map([['a1', { lat: 45, lon: 5 }]])}
			colors={new Map([['a1', '#008300']])}
		/>,
	)
	return screen.getByTestId('moyen-start').dataset.below
}

describe('MoyenStartMarkers', () => {
	it('keeps the name above its Moyen when no number is in the way', () => {
		expect(renderMarkers(44.9)).toBe('false')
	})

	it('moves the name below when a number sits just above the Moyen', () => {
		expect(renderMarkers(45.04)).toBe('true')
	})
})
