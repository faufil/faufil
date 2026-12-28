import { toHexPalette } from '@faufil/design-tokens'

import { themeColors } from './tokens'

const steps = toHexPalette()

// The planned legs of the Tournée on the map, which like every map color reads
// against the basemap, not the theme (see map-colors.ts): plain blue edged in white (the
// Plan IGN draws streams in dotted blue), and a dotted grey straight line where no path was
// found. The trip in progress (`mapColors.route`) is thicker and drawn above them.
export const tourMapColors = {
	leg: steps.blue[500],
	legCasing: themeColors.light.card,
	noPath: steps.warm[600],
} as const
