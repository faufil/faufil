// Guards the single-source-of-truth claim in README.md: parses apps/command's
// actual CSS custom properties and asserts they still match this package's
// exported tokens. A drift here means someone edited one side (index.css or
// colors.ts) without the other.

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { amber, blue, primary, red, secondary, semanticDark, semanticLight, warm } from './colors'
import { radius } from './radii'
import { fontFamily, fontSize, fontWeight, lineHeight } from './typography'

const here = dirname(fileURLToPath(import.meta.url))
const indexCssPath = resolve(here, '../../../apps/command/src/index.css')
const css = readFileSync(indexCssPath, 'utf-8')

function remToPx(value: string): number {
	const match = /^([\d.]+)rem$/.exec(value)
	if (!match) throw new Error(`Not a rem value: "${value}"`)
	return Number(match[1]) * 16
}

// --radius-sm etc. are `calc(var(--radius) * N)`, not resolvable by
// resolveValue's plain var() substitution — pull out the multiplier and
// apply it to --radius directly instead of writing a calc() evaluator.
function calcMultiplier(value: string): number {
	const match = /^calc\(var\(--radius\)\s*\*\s*([\d.]+)\)$/.exec(value)
	if (!match) throw new Error(`Not a "calc(var(--radius) * N)" value: "${value}"`)
	return Number(match[1])
}

function extractBlock(selector: string): Map<string, string> {
	const blockMatch = new RegExp(`${selector}\\s*\\{([^}]*)\\}`).exec(css)
	if (!blockMatch) throw new Error(`Could not find "${selector} { ... }" in ${indexCssPath}`)
	const declarations = new Map<string, string>()
	for (const match of blockMatch[1].matchAll(/--([\w-]+):\s*([^;]+);/g)) {
		declarations.set(`--${match[1]}`, match[2].trim())
	}
	return declarations
}

function resolveValue(value: string, scope: Map<string, string>): string {
	let resolved = value
	for (let i = 0; i < 10 && resolved.includes('var('); i++) {
		resolved = resolved.replace(/var\((--[\w-]+)\)/g, (_, name) => {
			const found = scope.get(name)
			if (found === undefined) throw new Error(`Unresolved CSS variable ${name}`)
			return found
		})
	}
	return resolved
}

function toKebab(camel: string): string {
	return camel.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
}

describe('apps/command/src/index.css stays in sync with @faufil/design-tokens', () => {
	const root = extractBlock(':root')
	const dark = extractBlock('\\.dark')

	it.each(Object.entries({ primary, secondary, warm, amber, red, blue }))(
		'%s raw scale matches',
		(name, scale) => {
			for (const [step, expected] of Object.entries(scale)) {
				const actual = root.get(`--${name}-${step}`)
				expect(actual, `--${name}-${step} in index.css`).toBe(expected)
			}
		},
	)

	it.each(Object.entries(semanticLight))('light --%s matches', (key, expected) => {
		const cssVar = `--${toKebab(key)}`
		const actual = resolveValue(root.get(cssVar) ?? '', root)
		expect(actual, `${cssVar} in :root`).toBe(expected)
	})

	it.each(Object.entries(semanticDark))('dark --%s matches', (key, expected) => {
		const cssVar = `--${toKebab(key)}`
		const merged = new Map([...root, ...dark])
		const actual = resolveValue(dark.get(cssVar) ?? root.get(cssVar) ?? '', merged)
		expect(actual, `${cssVar} in .dark`).toBe(expected)
	})
})

describe('apps/command/src/index.css @theme inline stays in sync with @faufil/design-tokens', () => {
	const theme = extractBlock('@theme inline')
	// --radius (the base) lives in :root, not @theme inline — only the
	// derived --radius-sm/md/lg/etc calc() scale is declared here.
	const radiusBasePx = remToPx(extractBlock(':root').get('--radius') ?? '')

	it.each(Object.entries(radius))('radius.%s matches --radius-%s', (step, expected) => {
		const cssVar = `--radius-${step}`
		const raw = theme.get(cssVar)
		if (raw === undefined) throw new Error(`${cssVar} not found in @theme inline`)
		// --radius-lg is `var(--radius)` directly, no calc() wrapper.
		const actual = raw === 'var(--radius)' ? radiusBasePx : radiusBasePx * calcMultiplier(raw)
		expect(actual, `${cssVar} in @theme inline`).toBe(expected)
	})

	it.each(Object.entries(fontFamily))('fontFamily.%s matches --font-%s', (step, expected) => {
		const cssVar = `--font-${step}`
		const raw = theme.get(cssVar)
		if (raw === undefined) throw new Error(`${cssVar} not found in @theme inline`)
		const actual = resolveValue(raw, theme)
		expect(actual, `${cssVar} in @theme inline`).toBe(expected)
	})

	it.each(Object.entries(fontSize))('fontSize.%s matches --text-%s', (step, expected) => {
		const cssVar = `--text-${step}`
		const raw = theme.get(cssVar)
		if (raw === undefined) throw new Error(`${cssVar} not found in @theme inline`)
		expect(remToPx(raw), `${cssVar} in @theme inline`).toBe(expected)
	})

	it.each(Object.entries(lineHeight))('lineHeight.%s matches --leading-%s', (step, expected) => {
		const cssVar = `--leading-${step}`
		const raw = theme.get(cssVar)
		if (raw === undefined) throw new Error(`${cssVar} not found in @theme inline`)
		expect(Number(raw), `${cssVar} in @theme inline`).toBe(expected)
	})

	it.each(Object.entries(fontWeight))(
		'fontWeight.%s matches --font-weight-%s',
		(step, expected) => {
			const cssVar = `--font-weight-${step}`
			const raw = theme.get(cssVar)
			expect(raw, `${cssVar} in @theme inline`).toBe(expected)
		},
	)
})
