import { describe, expect, it } from 'vitest'

import { buildCombinedAttribution, resolveBasemapAttributions } from './map-attribution'

// A source's `attribution` lives on the *live* Source instance
// (`map.getSource(id)`), not the raw style JSON (`map.getStyle().sources`) —
// see this function's own comment for why. These fixtures model that split:
// `getStyle` only supplies the set of source ids, `getSource` supplies each
// one's resolved attribution (possibly still unset, mid-fetch).
function fakeMap(sources: Record<string, { attribution?: string } | undefined>) {
	return {
		getStyle: () => ({ sources: Object.fromEntries(Object.keys(sources).map((id) => [id, {}])) }),
		getSource: (id: string) => sources[id],
	}
}

describe('resolveBasemapAttributions', () => {
	it('collects a distinct attribution per source', () => {
		const map = fakeMap({
			a: { attribution: '© OpenFreeMap' },
			b: { attribution: '© OpenStreetMap contributors' },
		})
		expect(resolveBasemapAttributions(map as never)).toEqual([
			'© OpenFreeMap',
			'© OpenStreetMap contributors',
		])
	})

	it('dedupes an attribution repeated across sources', () => {
		const map = fakeMap({ a: { attribution: '© IGN' }, b: { attribution: '© IGN' } })
		expect(resolveBasemapAttributions(map as never)).toEqual(['© IGN'])
	})

	it('skips a source whose attribution has not resolved yet (mid TileJSON fetch)', () => {
		const map = fakeMap({ a: {}, b: { attribution: '© Etalab' } })
		expect(resolveBasemapAttributions(map as never)).toEqual(['© Etalab'])
	})

	it('is empty before the style has loaded', () => {
		expect(resolveBasemapAttributions(undefined)).toEqual([])
		expect(
			resolveBasemapAttributions({
				getStyle: () => undefined,
				getSource: () => undefined,
			} as never),
		).toEqual([])
	})
})

describe('buildCombinedAttribution', () => {
	it('joins basemap then active layers with a middle dot, basemap first', () => {
		expect(
			buildCombinedAttribution(
				['© OpenFreeMap', '© OpenStreetMap contributors'],
				['Cadastre © Etalab', 'Pistes DFCI © Pompiers du Val'],
			),
		).toBe(
			'© OpenFreeMap · © OpenStreetMap contributors · Cadastre © Etalab · Pistes DFCI © Pompiers du Val',
		)
	})

	it('is just the basemap when no layer is active', () => {
		expect(buildCombinedAttribution(['© OpenFreeMap'], [])).toBe('© OpenFreeMap')
	})
})
