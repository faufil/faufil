// Le marqueur de POI de l'App PC est une pastille blanche : contour et icône
// portent la couleur du Type. Une couleur de Type très claire (jaune, blanc cassé)
// disparaîtrait sur ce fond, donc on l'assombrit jusqu'à un contraste non textuel
// suffisant (WCAG 2.1 §1.4.11, 3:1), même seuil que `resolveIconColor` côté App Terrain.

const HEX_RE = /^#([0-9a-fA-F]{6})$/
const MIN_CONTRAST_ON_WHITE = 3

type Rgb = [number, number, number]

function parseHex(hex: string): Rgb | null {
	const match = HEX_RE.exec(hex)
	if (!match) return null
	const value = match[1] as string
	return [
		Number.parseInt(value.slice(0, 2), 16),
		Number.parseInt(value.slice(2, 4), 16),
		Number.parseInt(value.slice(4, 6), 16),
	]
}

function channelToLinear(channel: number): number {
	const normalized = channel / 255
	return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
}

function luminance([r, g, b]: Rgb): number {
	return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b)
}

function contrastOnWhite(rgb: Rgb): number {
	return 1.05 / (luminance(rgb) + 0.05)
}

function toHex([r, g, b]: Rgb): string {
	return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

/**
 * Couleur à poser sur un fond blanc pour un Type de POI : la couleur du Type telle
 * quelle si elle y est lisible, sinon la même teinte assombrie. Ce qui n'est pas un
 * `#rrggbb` (jeton CSS comme `var(--primary)`) passe sans changement.
 */
export function resolvePoiColorOnWhite(color: string): string {
	const rgb = parseHex(color)
	if (!rgb || contrastOnWhite(rgb) >= MIN_CONTRAST_ON_WHITE) return color
	let factor = 1
	let darkened: Rgb = rgb
	while (contrastOnWhite(darkened) < MIN_CONTRAST_ON_WHITE && factor > 0) {
		factor -= 0.05
		darkened = [rgb[0] * factor, rgb[1] * factor, rgb[2] * factor]
	}
	return toHex(darkened)
}
