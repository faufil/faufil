import { contrastRatio } from '@faufil/design-tokens'

import type { ColorScheme, ThemeColors } from '../theme'

const TEXT_MIN_CONTRAST = 4.5

// An Asset Status color comes from the Operation and is the same in both themes.
// Written as text on the dark card, a dark one (navy, brown) would vanish: the label then
// takes `foreground` and the dot next to it keeps the color. Light keeps the color as is.
export function statusTextColor(
	statusColor: string,
	scheme: ColorScheme,
	colors: ThemeColors,
): string {
	if (scheme === 'light') return statusColor
	const ratio = contrastRatio(statusColor, colors.card)
	return ratio >= TEXT_MIN_CONTRAST ? statusColor : colors.foreground
}
