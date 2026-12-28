import type { ColorScheme, ThemeColors } from '../theme'

// The Moi card's status block: the status color, faint, behind its label
// (maquette 01, 02, 04). A color that isn't `#rrggbb` falls back to `muted`.
export function statusSurfaceColor(
	statusColor: string,
	scheme: ColorScheme,
	colors: ThemeColors,
): string {
	const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(statusColor)
	if (!hex) return colors.muted
	const [r, g, b] = hex.slice(1).map((part) => Number.parseInt(part, 16))
	return `rgba(${r}, ${g}, ${b}, ${scheme === 'light' ? 0.1 : 0.24})`
}
