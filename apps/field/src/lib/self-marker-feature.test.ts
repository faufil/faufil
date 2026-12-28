import {
	SELF_MARKER_ICON_ARROW,
	SELF_MARKER_ICON_DOT,
	buildSelfMarkerFeatureCollection,
	computeSelfMarkerRotation,
	nextSelfMarkerMemo,
} from './self-marker-feature'

const position = { lat: 45.75, lon: 4.85 }

describe('buildSelfMarkerFeatureCollection', () => {
	it('returns an empty FeatureCollection when there is no position yet', () => {
		expect(buildSelfMarkerFeatureCollection(null, null)).toEqual({
			type: 'FeatureCollection',
			features: [],
		})
	})

	it('places a single Point feature at the given position', () => {
		const result = buildSelfMarkerFeatureCollection(position, 90)

		expect(result.features).toHaveLength(1)
		expect(result.features[0]?.geometry).toEqual({
			type: 'Point',
			coordinates: [position.lon, position.lat],
		})
	})

	it('uses the arrow icon and carries the rotation when a heading is known', () => {
		const result = buildSelfMarkerFeatureCollection(position, 90)

		expect(result.features[0]?.properties).toMatchObject({
			icon: SELF_MARKER_ICON_ARROW,
			rotation: 90,
		})
	})

	// `null` heading (not yet resolved) falls back to the plain dot
	// rather than an arbitrary rotation, same behavior the removed
	// `SelfMarker` React component had.
	it('uses the dot icon and a 0 rotation when no heading has resolved yet', () => {
		const result = buildSelfMarkerFeatureCollection(position, null)

		expect(result.features[0]?.properties).toMatchObject({
			icon: SELF_MARKER_ICON_DOT,
			rotation: 0,
		})
	})
})

// The "Vous" arrow must stay pointing to the top of the screen in
// Navigation/heading-up mode (camera bearing = heading), and point to the real
// cap in north-up mode (camera bearing 0). The icon layer is viewport-aligned,
// so this rotation is a screen-relative angle.
describe('computeSelfMarkerRotation', () => {
	it('north-up (camera bearing 0): rotation equals the heading', () => {
		expect(computeSelfMarkerRotation(90, 0)).toBe(90)
		expect(computeSelfMarkerRotation(217, 0)).toBe(217)
		expect(computeSelfMarkerRotation(0, 0)).toBe(0)
	})

	it('heading-up (camera bearing = heading): icon points up (rotation 0)', () => {
		expect(computeSelfMarkerRotation(90, 90)).toBe(0)
		expect(computeSelfMarkerRotation(217, 217)).toBe(0)
		expect(computeSelfMarkerRotation(0, 0)).toBe(0)
	})

	it('returns null when there is no heading yet (rendered as the rotation-invariant dot)', () => {
		expect(computeSelfMarkerRotation(null, 0)).toBeNull()
		expect(computeSelfMarkerRotation(null, 120)).toBeNull()
	})
})

// The dedup that stops a stationary Moyen from re-uploading identical geometry
// 10×/s (the churn that filled the Java heap and OOM'd at resume). "No new
// FeatureCollection reference when nothing changed" is the whole point, so it's asserted
// by reference identity, not value equality.
describe('nextSelfMarkerMemo', () => {
	it('builds a fresh memo when there is no previous one', () => {
		const memo = nextSelfMarkerMemo(null, position, 90)
		// A value-equal snapshot (a copy, not the caller's object — see the mutation test).
		expect(memo.position).toEqual(position)
		expect(memo.rotation).toBe(90)
		expect(memo.collection.features).toHaveLength(1)
	})

	it('returns the SAME collection reference when position and rotation are unchanged', () => {
		const first = nextSelfMarkerMemo(null, position, 90)
		const second = nextSelfMarkerMemo(first, { lat: position.lat, lon: position.lon }, 90)
		// Same memo object → same collection reference → no new state, no re-upload.
		expect(second).toBe(first)
		expect(second.collection).toBe(first.collection)
	})

	it('keeps the same reference for a stationary Moyen with no fix yet (null → null)', () => {
		const first = nextSelfMarkerMemo(null, null, null)
		const second = nextSelfMarkerMemo(first, null, null)
		expect(second).toBe(first)
	})

	it('produces a new collection when the position moves (lat or lon)', () => {
		const first = nextSelfMarkerMemo(null, position, 90)
		const movedLat = nextSelfMarkerMemo(
			first,
			{ lat: position.lat + 0.0001, lon: position.lon },
			90,
		)
		expect(movedLat).not.toBe(first)
		expect(movedLat.collection).not.toBe(first.collection)

		const movedLon = nextSelfMarkerMemo(
			first,
			{ lat: position.lat, lon: position.lon + 0.0001 },
			90,
		)
		expect(movedLon.collection).not.toBe(first.collection)
	})

	it('produces a new collection when only the rotation changes', () => {
		const first = nextSelfMarkerMemo(null, position, 90)
		const rotated = nextSelfMarkerMemo(first, position, 91)
		expect(rotated).not.toBe(first)
		expect(rotated.collection).not.toBe(first.collection)
	})

	it('produces a new collection when the position appears or disappears (null ↔ set)', () => {
		const withPos = nextSelfMarkerMemo(null, position, 90)
		const lost = nextSelfMarkerMemo(withPos, null, 90)
		expect(lost).not.toBe(withPos)
		expect(lost.collection.features).toHaveLength(0)
	})

	// The bug the MapScreen animation test caught: `useAnimatedPosition` hands the timer a
	// single object mutated in place each frame. Storing the reference would compare it to
	// its own future value and never see the move — so the memo must snapshot by value.
	it('detects a move even when the SAME position object is mutated in place', () => {
		const live = { lat: 45.75, lon: 4.85 }
		const first = nextSelfMarkerMemo(null, live, 90)
		live.lat = 45.76 // same object reference, new value (what useAnimatedPosition does)
		const second = nextSelfMarkerMemo(first, live, 90)
		expect(second).not.toBe(first)
		expect(second.collection).not.toBe(first.collection)
		expect(second.collection.features[0]?.geometry.coordinates).toEqual([4.85, 45.76])
	})
})
