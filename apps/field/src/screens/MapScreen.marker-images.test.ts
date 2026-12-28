import { ICON_NAMES } from '@faufil/domain'

// Regression guard for a sprite-list fragility:
// `scripts/generate-marker-icon-sprites.mjs` used to carry its own hand-copied
// mirror of @faufil/domain's `ICON_NAMES`, so a new icon added there rendered
// no marker on the map (undefined `icon-image`) until someone remembered to
// regenerate sprites and update `MARKER_IMAGES` by hand — silently, since
// nothing failed. This test makes that drift a red test instead.
import { iconSpriteName } from '../lib/marker-feature'
import { MARKER_IMAGES } from '../lib/marker-images'

describe('MapScreen.MarkerLayers MARKER_IMAGES', () => {
	it('registers exactly one sprite per @faufil/domain ICON_NAMES entry', () => {
		const expectedKeys = ICON_NAMES.map(iconSpriteName).sort()
		const actualKeys = Object.keys(MARKER_IMAGES).sort()
		expect(actualKeys).toEqual(expectedKeys)
	})
})
