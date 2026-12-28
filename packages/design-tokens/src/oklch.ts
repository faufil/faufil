// Dependency-free OKLCH → sRGB hex conversion (Björn Ottosson's OKLab math —
// https://bottosson.github.io/posts/oklab/#converting-from-linear-srgb-to-oklab).
// Needed because oklch() is the single authored color format in this package
// (matches apps/command's CSS custom properties exactly), but React Native's
// StyleSheet has no oklch() support — it only understands hex/rgb/hsl. Rather
// than hand-maintain a parallel hex palette (the exact duplication this
// package exists to avoid), apps/field derives hex at import time from the
// same oklch values apps/command uses directly as CSS.

const OKLCH_PATTERN = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)(%)?\s*)?\)$/i

function clamp01(value: number): number {
	return Math.min(1, Math.max(0, value))
}

function linearToSrgb(channel: number): number {
	const clamped = clamp01(channel)
	return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055
}

function toHexByte(channel: number): string {
	return Math.round(clamp01(channel) * 255)
		.toString(16)
		.padStart(2, '0')
}

/** Parses a CSS `oklch(L C H)` or `oklch(L C H / A%)` string into its components. */
export function parseOklch(input: string): { l: number; c: number; h: number; alpha: number } {
	const match = OKLCH_PATTERN.exec(input.trim())
	if (!match) throw new Error(`Not a recognized oklch() string: "${input}"`)
	const [, l, c, h, alpha, isPercent] = match
	return {
		l: Number(l),
		c: Number(c),
		h: Number(h),
		alpha: alpha === undefined ? 1 : isPercent ? Number(alpha) / 100 : Number(alpha),
	}
}

/** Converts a CSS `oklch(...)` string to a `#rrggbb` (or `#rrggbbaa`) hex string. */
export function oklchToHex(input: string): string {
	const { l, c, h, alpha } = parseOklch(input)
	const hRad = (h * Math.PI) / 180
	const a = c * Math.cos(hRad)
	const b = c * Math.sin(hRad)

	const l_ = l + 0.3963377774 * a + 0.2158037573 * b
	const m_ = l - 0.1055613458 * a - 0.0638541728 * b
	const s_ = l - 0.0894841775 * a - 1.291485548 * b

	const l3 = l_ ** 3
	const m3 = m_ ** 3
	const s3 = s_ ** 3

	const r = linearToSrgb(+4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3)
	const g = linearToSrgb(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3)
	const bl = linearToSrgb(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3)

	const hex = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(bl)}`
	return alpha < 1 ? `${hex}${toHexByte(alpha)}` : hex
}
