import { mapColors } from '../theme/map-colors'

// A POI Type / Asset Status colour is configured server-side, by an
// Organization, with no constraint on the palette (yellow, beige, pale green
// are all legitimate field-signage choices). Every site that draws an icon or
// label *on top of* one of these colours was hardcoding white, which simply
// disappears on a light background. This is the single point of decision the
// issue asks for: given an arbitrary background colour, which of the design
// system's two text/icon tones (never raw `#000`/`#fff`, per the "no pure
// black or white" rule) reads best on it.

const HEX_RE = /^#([0-9a-fA-F]{6})$/

function parseHex(hex: string): { r: number; g: number; b: number } | null {
	const match = HEX_RE.exec(hex)
	if (!match) return null
	const value = match[1]
	return {
		r: Number.parseInt(value.slice(0, 2), 16),
		g: Number.parseInt(value.slice(2, 4), 16),
		b: Number.parseInt(value.slice(4, 6), 16),
	}
}

// WCAG 2.x relative luminance (the same formula behind the 4.5:1 text-contrast
// guideline): each channel is linearized before being weighted, since sRGB
// gamma-encodes toward perceived brightness rather than physical light.
function srgbChannelToLinear(channel: number): number {
	const normalized = channel / 255
	return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
}

function relativeLuminance({ r, g, b }: { r: number; g: number; b: number }): number {
	return (
		0.2126 * srgbChannelToLinear(r) +
		0.7152 * srgbChannelToLinear(g) +
		0.0722 * srgbChannelToLinear(b)
	)
}

// WCAG contrast ratio between two relative luminances, always ≥ 1.
function contrastRatio(a: number, b: number): number {
	const lighter = Math.max(a, b)
	const darker = Math.min(a, b)
	return (lighter + 0.05) / (darker + 0.05)
}

// The design system's own "dark" and "light" text tones: the light theme's
// `foreground` (a warm near-black, never `#000`) and `primaryForeground` (a warm
// near-white, never `#fff`). Fixed in both themes: they are chosen
// against a POI Type or Status color, which the theme does not change.
const DARK_FOREGROUND = mapColors.darkInk
const LIGHT_FOREGROUND = mapColors.lightInk
const DARK_LUMINANCE = relativeLuminance(parseHex(DARK_FOREGROUND) ?? { r: 0, g: 0, b: 0 })
const LIGHT_LUMINANCE = relativeLuminance(parseHex(LIGHT_FOREGROUND) ?? { r: 255, g: 255, b: 255 })

// Given a background colour (e.g. a POI Type's or an Asset Status's
// server-configured `color`), returns whichever of the design system's two
// text/icon tones has the higher contrast against it — never a raw `#fff`/
// `#000`. Falls back to `DARK_FOREGROUND` for anything that isn't a plain
// `#rrggbb` hex string, the same "degrade to a safe value rather than throw"
// discipline `withAlpha` (StatusDrawer.tsx) already applies to a neighbouring
// problem.
export function resolveForegroundColor(backgroundColor: string): string {
	const rgb = parseHex(backgroundColor)
	if (!rgb) return DARK_FOREGROUND
	const backgroundLuminance = relativeLuminance(rgb)
	const contrastWithDark = contrastRatio(backgroundLuminance, DARK_LUMINANCE)
	const contrastWithLight = contrastRatio(backgroundLuminance, LIGHT_LUMINANCE)
	return contrastWithLight > contrastWithDark ? LIGHT_FOREGROUND : DARK_FOREGROUND
}

// WCAG 2.1 §1.4.11 (non-text contrast): an icon is a graphical object, and 3:1
// is the bar it has to clear, not the 4.5:1 body-text one.
const ICON_MIN_CONTRAST = 3

// For an icon drawn on a POI Type colour. `resolveForegroundColor` maximizes
// contrast, which on the mid-luminance saturated colours the default catalog
// ships (red `#ef4444`, blue `#3b82f6`) lands on near-black by a hair: a dark
// glyph on saturated red reads as muddy, where the light one is what field
// signage uses. So the light tone wins whenever it clears the icon bar, and only
// a genuinely light background (yellow, bright green) falls back to the dark
// one. Text keeps `resolveForegroundColor`: it needs 4.5:1, a bar the light tone
// never clears without already winning there.
export function resolveIconColor(backgroundColor: string): string {
	const rgb = parseHex(backgroundColor)
	if (!rgb) return DARK_FOREGROUND
	const contrastWithLight = contrastRatio(relativeLuminance(rgb), LIGHT_LUMINANCE)
	return contrastWithLight >= ICON_MIN_CONTRAST ? LIGHT_FOREGROUND : DARK_FOREGROUND
}
