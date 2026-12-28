import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OPENFREEMAP_GLYPHS } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { MAP_STYLE_FILES, mapStyles } from './index'

interface Style {
	glyphs: string
	sources: Record<string, { type: string; url?: string; maxzoom?: number; attribution?: string }>
	layers: { layout?: Record<string, unknown> }[]
}

const readStyle = (file: string): Style => JSON.parse(readFileSync(join(__dirname, file), 'utf8'))

function fontsOf(value: unknown, into: Set<string>): Set<string> {
	if (typeof value === 'string') into.add(value)
	else if (Array.isArray(value)) for (const item of value) fontsOf(item, into)
	else if (value && typeof value === 'object')
		for (const item of Object.values(value)) fontsOf(item, into)
	return into
}

describe('GET /map-styles/:file', () => {
	it.each(MAP_STYLE_FILES)('serves %s without a session, cached for a day', async (file) => {
		const res = await mapStyles.request(`/${file}`)

		expect(res.status).toBe(200)
		expect(res.headers.get('Cache-Control')).toBe('public, max-age=86400')
		expect(res.headers.get('Content-Type')).toContain('application/json')
		expect(await res.json()).toEqual(readStyle(file))
	})

	it.each(['other.json', 'ign-plan', '..%2Fpackage.json', 'index.ts'])(
		'answers 404 for %s',
		async (name) => {
			const res = await mapStyles.request(`/${name}`)
			expect(res.status).toBe(404)
		},
	)
})

describe('the committed IGN style copies', () => {
	it.each([
		['ign-plan.json', 18],
		['ign-plan-offline.json', 14],
	] as const)(
		'%s: Noto Sans only, no source url, maxzoom %i, dated IGN attribution',
		(file, maxzoom) => {
			const style = readStyle(file)

			expect(style.glyphs).toBe(OPENFREEMAP_GLYPHS)

			const fonts = new Set<string>()
			for (const layer of style.layers) {
				const font = layer.layout?.['text-font']
				if (font !== undefined) fontsOf(font, fonts)
			}
			const fontNames = [...fonts].filter((s) => /[A-Z]/.test(s))
			expect(fontNames.length).toBeGreaterThan(0)
			for (const name of fontNames) expect(name).toMatch(/^Noto Sans /)

			const vector = Object.values(style.sources).filter((s) => s.type === 'vector')
			expect(vector).toHaveLength(1)
			for (const source of vector) {
				expect(source.url).toBeUndefined()
				expect(source.maxzoom).toBe(maxzoom)
				expect(source.attribution).toMatch(/IGN/)
				expect(source.attribution).toMatch(
					/\b(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) \d{4}$/,
				)
			}
		},
	)
})
