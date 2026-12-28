import {
	COMET_MAX_AGE_MS,
	COMET_MAX_POINTS,
	type CometPoint,
	buildCometFeatureCollection,
	pushCometPoint,
	withAlpha,
} from './comet-trail'

const at = (t: number, lat = 45.75, lon = 4.85): CometPoint => ({ lat, lon, t })

describe('pushCometPoint (bounded ring buffer)', () => {
	it('appends a new point', () => {
		const b = pushCometPoint([], at(0, 45.75, 4.85))
		expect(b).toHaveLength(1)
		expect(pushCometPoint(b, at(1000, 45.76, 4.86))).toHaveLength(2)
	})

	it('ignores a duplicate of the head (same coordinates), returning the same reference', () => {
		const b = pushCometPoint([], at(0, 45.75, 4.85))
		expect(pushCometPoint(b, at(500, 45.75, 4.85))).toBe(b)
	})

	it('drops points older than the age window', () => {
		let b: CometPoint[] = []
		b = pushCometPoint(b, at(0, 45.75, 4.85))
		b = pushCometPoint(b, at(1000, 45.76, 4.86))
		// A fix far enough past the window that both earlier points fall outside it.
		b = pushCometPoint(b, at(COMET_MAX_AGE_MS + 10_000, 45.77, 4.87))
		expect(b).toHaveLength(1)
		expect(b[0]?.lat).toBe(45.77)
		// A point exactly at the age boundary is still kept (inclusive window).
		const withBoundary = pushCometPoint([at(0, 45.75, 4.85)], at(COMET_MAX_AGE_MS, 45.78, 4.88))
		expect(withBoundary).toHaveLength(2)
	})

	it('never grows past COMET_MAX_POINTS', () => {
		let b: CometPoint[] = []
		for (let i = 0; i < COMET_MAX_POINTS + 25; i++) {
			// Distinct coords, all within the age window, one per ms.
			b = pushCometPoint(b, at(i, 45.75 + i * 1e-5, 4.85 + i * 1e-5))
		}
		expect(b).toHaveLength(COMET_MAX_POINTS)
		// The newest points are the ones kept.
		expect(b[b.length - 1]?.t).toBe(COMET_MAX_POINTS + 24)
	})
})

describe('buildCometFeatureCollection', () => {
	it('is empty below two points (no line to draw)', () => {
		expect(buildCometFeatureCollection([]).features).toHaveLength(0)
		expect(buildCometFeatureCollection([at(0)]).features).toHaveLength(0)
	})

	it('builds one oldest→newest LineString from the buffer', () => {
		const fc = buildCometFeatureCollection([at(0, 45.75, 4.85), at(1000, 45.76, 4.86)])
		expect(fc.features).toHaveLength(1)
		expect(fc.features[0]?.geometry.coordinates).toEqual([
			[4.85, 45.75],
			[4.86, 45.76],
		])
	})
})

describe('withAlpha', () => {
	it('converts #rrggbb to an rgba() string', () => {
		expect(withAlpha('#3b82f6', 0)).toBe('rgba(59, 130, 246, 0)')
		expect(withAlpha('#3b82f6', 0.9)).toBe('rgba(59, 130, 246, 0.9)')
	})
})
