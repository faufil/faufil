import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const { LocatedPointMarker } = await import('./located-point-marker')

describe('LocatedPointMarker', () => {
	it('marks a point asked with a marker', () => {
		render(
			<LocatedPointMarker target={{ kind: 'point', lat: 44.6871, lon: 5.4602, marker: true }} />,
		)
		expect(screen.getByTestId('located-point-marker')).toBeTruthy()
	})

	it('draws nothing for a point that already has its marker, or anything else', () => {
		const { container } = render(
			<>
				<LocatedPointMarker target={{ kind: 'point', lat: 44.6871, lon: 5.4602 }} />
				<LocatedPointMarker target={{ kind: 'poi', id: 'p1' }} />
				<LocatedPointMarker target={null} />
			</>,
		)
		expect(container.textContent).toBe('')
		expect(screen.queryByTestId('located-point-marker')).toBeNull()
	})
})
