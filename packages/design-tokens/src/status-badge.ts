// An Asset Status color is chosen by the Organization and drawn the same in both
// themes. A badge shows the status name in that color on a light tint of it, which a dark
// color (navy, brown) makes unreadable on the dark card, and a light one (yellow) on the
// white card. The label keeps the hue but moves its lightness until it reads at 4.5:1.

import { semanticDark, semanticLight } from './colors'
import { contrastRatio, relativeLuminance } from './contrast'
import { oklchToHex } from './oklch'
import { hexToOklch } from './oklch-from-hex'

export const TEXT_MIN_CONTRAST = 4.5

/** Share of the status color in the badge's tint, over the theme's card. */
export const STATUS_TINT = 0.15

const LIGHTNESS_STEP = 0.01

/** `color` at `alpha` over `surface`, as the browser paints a translucent fill (`#rrggbb`). */
export function blend(color: string, alpha: number, surface: string): string {
	const channel = (hex: string, start: number) => Number.parseInt(hex.slice(start, start + 2), 16)
	return `#${[1, 3, 5]
		.map((start) =>
			Math.round(channel(color, start) * alpha + channel(surface, start) * (1 - alpha))
				.toString(16)
				.padStart(2, '0'),
		)
		.join('')}`
}

/**
 * `color` (`#rrggbb`) as text on each of `backgrounds` (`#rrggbb`, the first one decides
 * the direction): unchanged when it already reaches `minRatio` on all of them, otherwise
 * the same hue made darker (light background) or lighter (dark background) until it does.
 * Falls back to black or white.
 */
export function readableOn(
	color: string,
	backgrounds: string | readonly string[],
	minRatio = TEXT_MIN_CONTRAST,
): string {
	const surfaces = typeof backgrounds === 'string' ? [backgrounds] : backgrounds
	const reads = (candidate: string) =>
		surfaces.every((surface) => contrastRatio(candidate, surface) >= minRatio)
	if (reads(color)) return color
	const { l, c, h } = hexToOklch(color)
	const darken = relativeLuminance(surfaces[0]) > 0.18
	const step = darken ? -LIGHTNESS_STEP : LIGHTNESS_STEP
	for (let lightness = l + step; lightness > 0 && lightness < 1; lightness += step) {
		const candidate = oklchToHex(`oklch(${lightness.toFixed(3)} ${c.toFixed(4)} ${h.toFixed(2)})`)
		if (reads(candidate)) return candidate
	}
	return darken ? '#000000' : '#ffffff'
}

export interface BadgeColors {
	text: string
	background: string
}

// The label also reads on the card and on `muted` (a hovered or selected row), so the
// same color serves a status written without its tint.
const surfaces = {
	light: { card: oklchToHex(semanticLight.card), muted: oklchToHex(semanticLight.muted) },
	dark: { card: oklchToHex(semanticDark.card), muted: oklchToHex(semanticDark.muted) },
} as const

type Theme = keyof typeof surfaces

const cache = new Map<string, Record<Theme, BadgeColors>>()

/** Opaque tint and readable label of a status badge, per theme, for a `#rrggbb` color. */
export function statusBadgeColors(color: string): Record<Theme, BadgeColors> {
	const key = color.toLowerCase()
	const cached = cache.get(key)
	if (cached) return cached
	const forTheme = ({ card, muted }: (typeof surfaces)[Theme]): BadgeColors => {
		const background = blend(key, STATUS_TINT, card)
		return { background, text: readableOn(key, [background, card, muted]) }
	}
	const colors = { light: forTheme(surfaces.light), dark: forTheme(surfaces.dark) }
	cache.set(key, colors)
	return colors
}
