import { computeScaleBar, metersPerPixel } from './scale-bar'

// MapLibre lays the world out on 512px at zoom 0, not 256px.
describe('metersPerPixel', () => {
	it('uses MapLibre 512px world at zoom 0', () => {
		// the equator (40,075,016.686 m) over 512px is 78,271.517 m per pixel
		expect(metersPerPixel(0, 0)).toBeCloseTo(78_271.517, 2)
	})

	it('halves per zoom level and shrinks with cos(latitude)', () => {
		expect(metersPerPixel(15, 0)).toBeCloseTo(2.3887, 4)
		expect(metersPerPixel(15, 60)).toBeCloseTo(2.3887 / 2, 4)
	})
})

describe('computeScaleBar on a known zoom', () => {
	it('draws 200 m over the matching pixel width', () => {
		// zoom 15 at the equator: 2.3887 m/px, so 90px covers ~215 m and the bar
		// rounds down to 200 m, drawn over 200 / 2.3887 ≈ 83.7px. The 256px
		// convention drew the same 200 m label over half that width.
		const result = computeScaleBar(15, 0, 90, 'en')

		expect(result?.label).toBe('200 m')
		expect(result?.widthPx).toBeCloseTo(83.73, 1)
	})
})
