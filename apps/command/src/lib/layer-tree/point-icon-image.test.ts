import { describe, expect, it } from 'vitest'

import { iconShapes, pointIconImageId, svgShapePath } from './point-icon-image'

function shape(markup: string): Element {
	const svg = new DOMParser().parseFromString(
		`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`,
		'image/svg+xml',
	)
	return svg.documentElement.firstElementChild as Element
}

describe('point icon images', () => {
	it('reads every SVG shape Lucide draws with as path data', () => {
		expect(svgShapePath(shape('<path d="M1 2h3"/>'))).toBe('M1 2h3')
		expect(svgShapePath(shape('<circle cx="12" cy="10" r="3"/>'))).toBe(
			'M 9 10 a 3 3 0 1 0 6 0 a 3 3 0 1 0 -6 0 Z',
		)
		expect(svgShapePath(shape('<line x1="1" y1="2" x2="3" y2="4"/>'))).toBe('M 1 2 L 3 4')
		expect(svgShapePath(shape('<polyline points="1 2 3 4 5 6"/>'))).toBe('M 1 2 L 3 4 L 5 6')
		expect(svgShapePath(shape('<polygon points="1,2 3,4 5,6"/>'))).toBe('M 1 2 L 3 4 L 5 6 Z')
		expect(svgShapePath(shape('<rect x="2" y="2" width="20" height="10"/>'))).toBe(
			'M 2 2 h 20 v 10 h -20 Z',
		)
		expect(svgShapePath(shape('<rect x="2" y="2" width="20" height="10" rx="2"/>'))).toMatch(
			/^M 4 2 h 16 a 2 2/,
		)
	})

	it('draws a Lucide icon and one Faufil drew itself', () => {
		for (const name of ['Hospital', 'ParkingCircle', 'Utensils'] as const) {
			expect(iconShapes(name).length).toBeGreaterThan(0)
		}
		expect(iconShapes('FireHydrant').length).toBeGreaterThan(0)
	})

	it('names the image after the icon', () => {
		expect(pointIconImageId('Hospital')).toBe('layer-icon-Hospital')
	})
})
