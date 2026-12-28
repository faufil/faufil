import type { IconName } from '@faufil/domain'

import { buildMarkerFeatureCollection } from './marker-feature'
import { MARKER_IMAGES } from './marker-images'

// A Type saved by a newer app version can carry an icon key this
// installed build doesn't know. Its marker keeps a pictogram (the same
// fallback the lists use) instead of an `icon-image` with no sprite.
const unknownIcon = 'IconFromANewerVersion' as IconName

const moyen = {
	assetId: 'asset-1',
	name: 'Bateau 1',
	lat: 46.1,
	lon: 5.2,
	icon: unknownIcon,
	color: '#16a34a',
}
const poi = {
	id: 'poi-1',
	name: 'Poste de secours',
	lat: 45.75,
	lon: 4.85,
	icon: unknownIcon,
	color: '#dc2626',
	hasActiveAssignment: false,
}
const pending = {
	clientId: 'pending-poi-1',
	name: 'Point de rassemblement',
	lat: 45.76,
	lon: 4.86,
	icon: unknownIcon,
	color: '#1d4ed8',
}

describe('marker with an icon key unknown to this build', () => {
	it('draws a Moyen with the truck sprite', () => {
		const result = buildMarkerFeatureCollection([moyen], [], true, true)

		expect(result.features[0]?.properties.icon).toBe('poi-truck')
	})

	it('draws a POI, a POI being created and an unsynced POI with the pin sprite', () => {
		const result = buildMarkerFeatureCollection(
			[],
			[poi],
			true,
			true,
			[pending],
			[{ ...pending, clientId: 'unsynced-1', failed: false }],
		)

		expect(result.features.map((f) => f.properties.icon)).toEqual([
			'poi-map-pin',
			'poi-map-pin',
			'poi-map-pin',
		])
	})

	it('only ever names a registered sprite', () => {
		const result = buildMarkerFeatureCollection([moyen], [poi], true, true)

		for (const feature of result.features) {
			expect(MARKER_IMAGES).toHaveProperty([feature.properties.icon])
		}
	})

	it('keeps a known icon, new ones included', () => {
		const result = buildMarkerFeatureCollection(
			[{ ...moyen, icon: 'InflatableBoat' }],
			[],
			true,
			true,
		)

		expect(result.features[0]?.properties.icon).toBe('poi-inflatable-boat')
	})
})
