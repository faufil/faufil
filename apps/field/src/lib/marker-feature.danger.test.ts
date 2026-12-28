import { buildMarkerFeatureCollection } from './marker-feature'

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

describe('dangerous POI mark', () => {
	it('flags a dangerous POI so the map can draw its danger sign', () => {
		const result = buildMarkerFeatureCollection([moyen], [{ ...poi, dangerous: true }], true, true)

		expect(result.features.map((f) => f.properties.dangerous)).toEqual([false, true])
	})

	it('leaves a POI without the flag unmarked', () => {
		const result = buildMarkerFeatureCollection([], [poi], true, true)

		expect(result.features[0]?.properties.dangerous).toBe(false)
	})
})
