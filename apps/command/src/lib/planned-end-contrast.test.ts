import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// The orange of the last hour (header and banner) and the green of the closed banner
// keep a contrast of at least 4.5, in light and dark. Read from the theme itself, so a
// change of palette fails here first.
const css = readFileSync(path.resolve(__dirname, '../index.css'), 'utf8')

function token(name: string): string {
	const match = css.match(new RegExp(`--${name}:\\s*([^;]+);`))
	if (!match?.[1]) throw new Error(`--${name} not found in index.css`)
	const value = match[1].trim()
	const reference = value.match(/^var\(--(.+)\)$/)
	return reference?.[1] ? token(reference[1]) : value
}

type Rgb = [number, number, number] // gamma-encoded sRGB, 0..1

function oklchToRgb(value: string): Rgb {
	const match = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/)
	if (!match) throw new Error(`not an opaque oklch(): ${value}`)
	const [l, c, h] = match.slice(1).map(Number) as [number, number, number]
	const a = c * Math.cos((h * Math.PI) / 180)
	const b = c * Math.sin((h * Math.PI) / 180)
	const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
	const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
	const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
	const linear = [
		4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
		-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
		-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
	]
	const encode = (x: number) => {
		const v = Math.min(1, Math.max(0, x))
		return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
	}
	return linear.map(encode) as Rgb
}

// `bg-x/40` over the page: browsers blend the encoded values.
const over = (top: Rgb, alpha: number, bottom: Rgb): Rgb =>
	top.map((v, i) => v * alpha + (bottom[i] as number) * (1 - alpha)) as Rgb

function luminance(rgb: Rgb): number {
	const [r, g, b] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Rgb
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(text: Rgb, background: Rgb): number {
	const [light, dark] = [luminance(text), luminance(background)].sort((x, y) => y - x) as [
		number,
		number,
	]
	return (light + 0.05) / (dark + 0.05)
}

const color = (name: string) => oklchToRgb(token(name))
// `.dark` redefines --background; `token` reads the first (light) definition.
const darkBackground = oklchToRgb(
	css.match(/\.dark\s*{[^}]*--background:\s*([^;]+);/)?.[1]?.trim() ?? '',
)
const lightBackground = color('background')

describe('planned end colours', () => {
	it('tells a pair that fails from one that passes', () => {
		expect(contrast(color('amber-500'), lightBackground)).toBeLessThan(4.5)
		expect(contrast([0, 0, 0], [1, 1, 1])).toBeCloseTo(21, 0)
	})
	it('header text in the last hour', () => {
		expect(contrast(color('amber-900'), lightBackground)).toBeGreaterThanOrEqual(4.5)
		expect(contrast(color('amber-300'), darkBackground)).toBeGreaterThanOrEqual(4.5)
	})
	it('last hour banner', () => {
		expect(contrast(color('amber-900'), color('amber-100'))).toBeGreaterThanOrEqual(4.5)
		const dark = over(color('amber-900'), 0.4, darkBackground)
		expect(contrast(color('amber-100'), dark)).toBeGreaterThanOrEqual(4.5)
	})
	it('closed banner and « Essai » tag', () => {
		expect(contrast(color('primary-800'), color('primary-50'))).toBeGreaterThanOrEqual(4.5)
		const dark = over(color('primary-800'), 0.4, darkBackground)
		expect(contrast(color('primary-100'), dark)).toBeGreaterThanOrEqual(4.5)
	})
})
