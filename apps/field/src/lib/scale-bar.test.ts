import { computeScaleBar } from './scale-bar'

describe('computeScaleBar', () => {
	it('picks a round distance (1/2/5 × 10^n) that fits within the max bar width', () => {
		const result = computeScaleBar(15, 0, 90, 'en')

		expect(result).not.toBeNull()
		// Round distance, not the raw "whatever 90px happens to cover" value —
		// the label's numeric part, stripped of its power of ten, must reduce
		// to exactly 1, 2, or 5 (e.g. "200 m" ok, "487 m" not).
		expect(isNiceDistance(metersFromLabel(result?.label ?? ''))).toBe(true)
	})

	it('returns a smaller ground distance as zoom increases (more detail, same bar width)', () => {
		const far = computeScaleBar(10, 45, 90, 'en')
		const near = computeScaleBar(18, 45, 90, 'en')

		expect(far).not.toBeNull()
		expect(near).not.toBeNull()
		expect(near?.widthPx ?? 0).toBeGreaterThan(0)
		// Same nominal bar width budget, but zoom 18 covers far less ground than
		// zoom 10 — extract the numeric meters back out of the label isn't
		// reliable (km vs m), so compare via the same helper directly instead.
		const farMeters = metersFromLabel(far?.label ?? '')
		const nearMeters = metersFromLabel(near?.label ?? '')
		expect(nearMeters).toBeLessThan(farMeters)
	})

	it('accounts for latitude — the same zoom covers less ground near the poles (Mercator)', () => {
		const equator = computeScaleBar(12, 0, 90, 'en')
		const highLatitude = computeScaleBar(12, 70, 90, 'en')

		expect(equator).not.toBeNull()
		expect(highLatitude).not.toBeNull()
		// Web Mercator stretches east-west distances the closer to the poles —
		// the same pixel budget covers fewer real-world meters up there. (Bar
		// *pixel width* itself isn't a useful comparison: the "nice number"
		// rounding keeps it within roughly the same envelope regardless of
		// latitude — it's the ground distance it represents that shrinks.)
		expect(metersFromLabel(highLatitude?.label ?? '')).toBeLessThan(
			metersFromLabel(equator?.label ?? ''),
		)
	})

	it('formats the label using the same m/km convention as the rest of the app', () => {
		// zoom 5 at the equator covers a huge distance per pixel — comfortably
		// into km territory for a 90px bar.
		const result = computeScaleBar(5, 0, 90, 'en')

		expect(result?.label).toMatch(/km$/)
	})

	it('never returns a bar wider than the requested max width', () => {
		for (const zoom of [0, 3, 8, 12, 16, 20]) {
			const result = computeScaleBar(zoom, 20, 90, 'en')
			if (result) expect(result.widthPx).toBeLessThanOrEqual(90)
		}
	})

	it('returns null at the poles, where Mercator scale degenerates to zero', () => {
		expect(computeScaleBar(12, 90, 90, 'en')).toBeNull()
		expect(computeScaleBar(12, -90, 90, 'en')).toBeNull()
	})

	it('returns null for non-finite input', () => {
		expect(computeScaleBar(Number.NaN, 45, 90, 'en')).toBeNull()
		expect(computeScaleBar(12, Number.NaN, 90, 'en')).toBeNull()
		expect(computeScaleBar(Number.POSITIVE_INFINITY, 45, 90, 'en')).toBeNull()
	})
})

function metersFromLabel(label: string): number {
	const match = /^([\d.]+)\s*(m|km)$/.exec(label)
	if (!match) return Number.NaN
	const value = Number.parseFloat(match[1])
	return match[2] === 'km' ? value * 1000 : value
}

function isNiceDistance(meters: number): boolean {
	if (!Number.isFinite(meters) || meters <= 0) return false
	const exponent = Math.floor(Math.log10(meters))
	const fraction = meters / 10 ** exponent
	return [1, 2, 5].some((nice) => Math.abs(fraction - nice) < 1e-9)
}
