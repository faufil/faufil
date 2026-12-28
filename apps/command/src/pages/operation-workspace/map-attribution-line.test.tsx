import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { MapAttributionLine } from './map-attribution-line'

// The full text lives in the strip's `title`; the strip must take the
// pointer itself, or a text-only attribution (IGN, satellite) has no hover target
// and its truncated end can never be read.
describe('MapAttributionLine', () => {
	it('keeps the tooltip reachable when no segment is a link', () => {
		const text = 'IGN-F/Géoportail | Calque saisi à la main, au texte volontairement long'
		render(<MapAttributionLine segments={[{ text }]} />)

		const strip = screen.getByTitle(text)
		expect(strip.className).not.toContain('pointer-events-none')
		expect(screen.queryByRole('link')).toBeNull()
	})

	it('renders links that open in a new tab', () => {
		render(
			<MapAttributionLine
				segments={[{ text: '© OpenStreetMap', href: 'https://www.openstreetmap.org/copyright' }]}
			/>,
		)

		const link = screen.getByRole('link', { name: '© OpenStreetMap' })
		expect(link.getAttribute('target')).toBe('_blank')
		expect(link.getAttribute('rel')).toBe('noopener noreferrer')
	})

	it('renders nothing without segments', () => {
		const { container } = render(<MapAttributionLine segments={[]} />)
		expect(container.firstChild).toBeNull()
	})
})
