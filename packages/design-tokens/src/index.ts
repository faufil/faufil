export { amber, blue, primary, red, secondary, semanticDark, semanticLight, warm } from './colors'
export { contrastRatio, relativeLuminance } from './contrast'
export { faufilLogo, type LogoPath } from './logo'
export { oklchToHex, parseOklch } from './oklch'
export { radius } from './radii'
export { shadow } from './shadows'
export { spacing } from './spacing'
export { type SendChannelColor, sendChannelColors } from './send-channel'
export { statusBadgeColors } from './status-badge'
export { fontFamily, fontSize, fontWeight, lineHeight } from './typography'
import { amber, blue, primary, red, secondary, semanticDark, semanticLight, warm } from './colors'
import { oklchToHex } from './oklch'

function mapValues<T extends Record<string, string>>(scale: T): { [K in keyof T]: string } {
	return Object.fromEntries(
		Object.entries(scale).map(([key, value]) => [key, oklchToHex(value)]),
	) as { [K in keyof T]: string }
}

/** Hex equivalents of every raw scale, for consumers with no oklch() support (React Native). */
export function toHexPalette() {
	return {
		primary: mapValues(primary),
		secondary: mapValues(secondary),
		warm: mapValues(warm),
		amber: mapValues(amber),
		red: mapValues(red),
		blue: mapValues(blue),
	}
}

/** Hex equivalents of the resolved semantic tokens, per theme. */
export function toHexSemantic() {
	return {
		light: mapValues(semanticLight),
		dark: mapValues(semanticDark),
	}
}
