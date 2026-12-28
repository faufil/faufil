import { contrastRatio } from '@faufil/design-tokens'

import type { MapStyleId } from '../lib/map-styles'
import { mapLabelInk } from './map-colors'

// A name on the map is read through its halo, whatever the basemap under it.
it.each<MapStyleId>([
	'streets',
	'positron',
	'dark',
	'satellite',
	'topo',
	'ign-plan',
	'ign-ortho',
	'hot',
])('keeps a map name readable on its halo on « %s »', (styleId) => {
	const { text, halo } = mapLabelInk(styleId)
	expect(contrastRatio(text, halo)).toBeGreaterThanOrEqual(4.5)
})
