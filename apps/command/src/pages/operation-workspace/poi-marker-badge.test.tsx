import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PoiMarkerBadge } from './poi-marker-badge'

const TYPE = {
	id: 't1',
	name: 'Poste',
	icon: 'MapPin',
	color: '#2563eb',
} as Parameters<typeof PoiMarkerBadge>[0]['poiType']

describe('PoiMarkerBadge', () => {
	it('puts the POI Type color on the outline and icon, on a white fill', () => {
		render(<PoiMarkerBadge poi={{ dangerous: false }} poiType={TYPE} />)
		const badge = screen.getByTestId('poi-marker-badge')
		expect(badge.className).toContain('bg-white')
		expect(badge.style.backgroundColor).toBe('')
		expect(badge.style.borderColor).toBe('rgb(37, 99, 235)')
		expect(badge.style.color).toBe('rgb(37, 99, 235)')
	})

	it('falls back to the primary token when the POI has no Type', () => {
		render(<PoiMarkerBadge poi={{ dangerous: false }} poiType={undefined} />)
		expect(screen.getByTestId('poi-marker-badge').style.borderColor).toBe('var(--primary)')
	})

	it('does not show the danger badge on a non-dangerous POI', () => {
		const { container } = render(<PoiMarkerBadge poi={{ dangerous: false }} poiType={TYPE} />)
		expect(screen.queryByTestId('poi-marker-danger')).toBeNull()
		expect(container.querySelector('.pulse-ring')).toBeNull()
	})

	it('shows an animated, named danger badge on a dangerous POI, outline unchanged', () => {
		render(<PoiMarkerBadge poi={{ dangerous: true }} poiType={TYPE} />)
		const danger = screen.getByTestId('poi-marker-danger')
		expect(danger.className).toContain('pulse-ring')
		expect(danger.getAttribute('aria-label')).toBeTruthy()
		expect(screen.getByTestId('poi-marker-badge').style.borderColor).toBe('rgb(37, 99, 235)')
	})
})
