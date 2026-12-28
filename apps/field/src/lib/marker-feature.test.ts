import { PENDING_MARKER_OPACITY, buildMarkerFeatureCollection } from './marker-feature'

const moyen = {
	assetId: 'asset-1',
	name: 'Bateau 1',
	lat: 46.1,
	lon: 5.2,
	icon: 'Ship' as const,
	color: '#16a34a',
}
const poi = {
	id: 'poi-1',
	name: 'Poste de secours',
	lat: 45.75,
	lon: 4.85,
	icon: 'Flag' as const,
	color: '#dc2626',
	hasActiveAssignment: false,
}

describe('buildMarkerFeatureCollection', () => {
	it('combines Moyens and POIs into one FeatureCollection', () => {
		const result = buildMarkerFeatureCollection([moyen], [poi], true, true)

		expect(result.features).toHaveLength(2)
		expect(result.features.map((f) => f.properties.kind)).toEqual(['moyen', 'poi'])
	})

	it('places each feature at its own coordinate', () => {
		const result = buildMarkerFeatureCollection([moyen], [poi], true, true)

		expect(result.features[0]?.geometry).toEqual({
			type: 'Point',
			coordinates: [moyen.lon, moyen.lat],
		})
		expect(result.features[1]?.geometry).toEqual({
			type: 'Point',
			coordinates: [poi.lon, poi.lat],
		})
	})

	it('carries the Moyen/POI id so a tap handler can identify the feature', () => {
		const result = buildMarkerFeatureCollection([moyen], [poi], true, true)

		expect(result.features[0]?.properties.moyenAssetId).toBe('asset-1')
		expect(result.features[1]?.properties.poiId).toBe('poi-1')
	})

	it("maps a Moyen's Asset Type icon to its kebab-case, poi-prefixed sprite name", () => {
		const result = buildMarkerFeatureCollection([{ ...moyen, icon: 'Sailboat' }], [], true, true)

		expect(result.features[0]?.properties.icon).toBe('poi-sailboat')
	})

	it('tints a Moyen with its Status color', () => {
		const result = buildMarkerFeatureCollection([moyen], [], true, true)

		expect(result.features[0]?.properties.iconColor).toBe(moyen.color)
	})

	it("maps a POI's icon to its kebab-case, poi-prefixed sprite name", () => {
		const result = buildMarkerFeatureCollection([], [{ ...poi, icon: 'AlertTriangle' }], true, true)

		expect(result.features[0]?.properties.icon).toBe('poi-alert-triangle')
	})

	it("uses the POI Type's own color when not dispatched", () => {
		const result = buildMarkerFeatureCollection([], [poi], true, true)

		expect(result.features[0]?.properties.iconColor).toBe(poi.color)
	})

	it('switches to the amber dispatch color once a POI has an active assignment', () => {
		const result = buildMarkerFeatureCollection(
			[],
			[{ ...poi, hasActiveAssignment: true }],
			true,
			true,
		)

		expect(result.features[0]?.properties.iconColor).not.toBe(poi.color)
		expect(result.features[0]?.properties.hasActiveAssignment).toBe(true)
	})

	it('empties a Moyen name when showMoyenLabels is off', () => {
		const result = buildMarkerFeatureCollection([moyen], [], false, true)

		expect(result.features[0]?.properties.name).toBe('')
	})

	it('empties a POI name when showPoiLabels is off and it has no active assignment', () => {
		const result = buildMarkerFeatureCollection([], [poi], true, false)

		expect(result.features[0]?.properties.name).toBe('')
	})

	it("keeps a dispatched POI's name visible even when showPoiLabels is off", () => {
		const result = buildMarkerFeatureCollection(
			[],
			[{ ...poi, hasActiveAssignment: true }],
			true,
			false,
		)

		expect(result.features[0]?.properties.name).toBe(poi.name)
	})

	// The rule: lower symbolSortKey wins placement priority once
	// text-allow-overlap is false — a dispatched POI must sort below (not
	// above) a plain POI or Moyen.
	it('gives a dispatched POI the lowest symbolSortKey, then plain POIs, then Moyens', () => {
		const result = buildMarkerFeatureCollection(
			[moyen],
			[poi, { ...poi, id: 'poi-2', hasActiveAssignment: true }],
			true,
			true,
		)

		const byKind = Object.fromEntries(
			result.features.map((f) => [
				f.properties.poiId ?? f.properties.moyenAssetId,
				f.properties.symbolSortKey,
			]),
		)
		expect(byKind['poi-2']).toBeLessThan(byKind['poi-1'])
		expect(byKind['poi-1']).toBeLessThan(byKind['asset-1'])
	})
})

// A POI being created rides the same source and the same layers. What must hold is
// that the rest of the map cannot mistake it for a real one.
describe('provisional POI markers', () => {
	const pending = {
		clientId: 'pending-poi-1',
		name: 'Point de rassemblement',
		lat: 45.76,
		lon: 4.86,
		icon: 'Flag' as const,
		color: '#1d4ed8',
	}

	it('adds a feature of its own kind, carrying no server id', () => {
		const result = buildMarkerFeatureCollection([moyen], [poi], true, true, [pending])
		const provisional = result.features.find((f) => f.properties.kind === 'pending-poi')

		expect(provisional).toBeDefined()
		// Tap handling and destination assignment are both keyed on `poiId` — absent here,
		// so neither can reach it. That is the criterion, enforced by construction.
		expect(provisional?.properties.poiId).toBeUndefined()
		expect(provisional?.properties.moyenAssetId).toBeUndefined()
		expect(provisional?.geometry.coordinates).toEqual([4.86, 45.76])
	})

	it('draws it lighter than an established marker', () => {
		const result = buildMarkerFeatureCollection([moyen], [poi], true, true, [pending])

		expect(
			result.features.find((f) => f.properties.kind === 'pending-poi')?.properties.markerOpacity,
		).toBe(PENDING_MARKER_OPACITY)
		// Everything else stays fully opaque — the paint expression is per-feature.
		expect(
			result.features
				.filter((f) => f.properties.kind !== 'pending-poi')
				.every((f) => f.properties.markerOpacity === 1),
		).toBe(true)
	})

	// The name just typed *is* the confirmation that the right point was created, so it
	// shows regardless of the POI-label toggle — and it goes away on its own in seconds.
	it('always labels it, even with POI labels turned off', () => {
		const result = buildMarkerFeatureCollection([moyen], [poi], true, false, [pending])

		expect(result.features.find((f) => f.properties.kind === 'pending-poi')?.properties.name).toBe(
			'Point de rassemblement',
		)
	})

	// Every existing call site passes four arguments; none of them creates anything.
	it('adds nothing when no creation is in flight', () => {
		expect(buildMarkerFeatureCollection([moyen], [poi], true, true).features).toHaveLength(2)
	})

	it('keeps two simultaneous creations as two distinct features', () => {
		const result = buildMarkerFeatureCollection([], [], true, true, [
			pending,
			{ ...pending, clientId: 'pending-poi-2', name: 'Second', lat: 45.77 },
		])

		expect(result.features).toHaveLength(2)
		expect(result.features.map((f) => f.properties.name)).toEqual([
			'Point de rassemblement',
			'Second',
		])
	})
})
