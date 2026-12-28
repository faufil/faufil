// The inverse of oklch.ts's oklchToHex (same OKLab matrices), so a color an
// Organization picks in hex can have its lightness moved while keeping its hue.

function srgbToLinear(channel: number): number {
	return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

/** Converts a `#rrggbb` hex string to its OKLCH components (inverse of `oklchToHex`). */
export function hexToOklch(hex: string): { l: number; c: number; h: number } {
	const value = hex.replace('#', '')
	const [r, g, b] = [0, 2, 4].map((start) =>
		srgbToLinear(Number.parseInt(value.slice(start, start + 2), 16) / 255),
	)

	const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
	const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
	const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)

	const l = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
	const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
	const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_

	const h = (Math.atan2(bb, a) * 180) / Math.PI
	return { l, c: Math.hypot(a, bb), h: h < 0 ? h + 360 : h }
}
