import { contrastRatio } from '@faufil/design-tokens'

import type { MapStyleId } from '../lib/map-styles'
import { offlineZoneInk } from './offline-zone-ink'
import { themeColors } from './tokens'

const STYLES: MapStyleId[] = [
	'streets',
	'positron',
	'dark',
	'satellite',
	'topo',
	'ign-plan',
	'ign-ortho',
	'hot',
]

// The tag's text is the casing color on the frame color: readable on every basemap.
it.each(STYLES)('keeps the offline zone tag readable on « %s »', (styleId) => {
	const { frame, casing } = offlineZoneInk(styleId)
	expect(contrastRatio(casing, frame)).toBeGreaterThanOrEqual(4.5)
})

it('draws the frame light green on a dark casing over « Nuit » (maquette 10)', () => {
	expect(offlineZoneInk('dark')).toEqual({
		frame: themeColors.dark.primary,
		casing: themeColors.dark.background,
	})
	expect(offlineZoneInk('ign-plan').casing).toBe(themeColors.light.card)
})
