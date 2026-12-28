import { describe, expect, it } from 'vitest'

import { countCatalogCategories } from './catalog-load'
import { type SearchOptions, searchSnapshot } from './search'
import { type Snapshot, type SnapshotEntry, normalizeSearchText } from './snapshot'
import rawSnapshot from './snapshot.json'

function entry(overrides: Partial<SnapshotEntry> & { id: string }): SnapshotEntry {
	const names = overrides.names ?? { fr: overrides.id, en: overrides.id }
	return {
		type: 'xyz',
		category: 'basemap',
		countryIso: null,
		bbox: [-180, -85, 180, 85],
		priority: 0,
		license: 'ODbL-1.0',
		kind: 'raster-tiles',
		draft: {
			sourceLabel: 'X',
			urlTemplate: 'https://example.org/{z}/{x}/{y}.png',
			attribution: '© X',
		},
		searchText: normalizeSearchText(`${names.fr} ${names.en}`),
		...overrides,
		names,
	} as SnapshotEntry
}

const LYON = { west: 4.7, south: 45.6, east: 5.0, north: 45.9 }
const COMMITTED = rawSnapshot as Snapshot

function searchMapLayerSuggestions(query: string, options: SearchOptions) {
	return searchSnapshot(COMMITTED, query, options)
}

const TILES = ['raster-tiles'] as const

describe('searchMapLayerSuggestions (committed snapshot)', () => {
	it('puts the IGN cadastre first among tiles for « cadastre » on a Lyon Périmètre', () => {
		const results = searchMapLayerSuggestions('cadastre', {
			perimeter: LYON,
			locale: 'fr',
			kinds: TILES,
		})
		expect(results[0]?.id).toBe('fr-ign-cadastre-wmts')
	})

	it('returns the four Arcep 4G operators for « Arcep » and for « couverture »', () => {
		const ARCEP = [
			'fr-arcep-4g-bouygues',
			'fr-arcep-4g-free',
			'fr-arcep-4g-orange',
			'fr-arcep-4g-sfr',
		]
		for (const query of ['Arcep', 'couverture']) {
			const ids = searchMapLayerSuggestions(query, { locale: 'fr' }).map((result) => result.id)
			expect(ids).toEqual(expect.arrayContaining(ARCEP))
		}
	})

	it('still returns the IGN cadastre without Périmètre', () => {
		const results = searchMapLayerSuggestions('cadastre', { locale: 'fr' })
		expect(results.map((result) => result.id)).toContain('fr-ign-cadastre-wmts')
	})

	it('finds an accented name without the accent', () => {
		const accented = searchSnapshot(
			{
				entries: [entry({ id: 'a', names: { fr: 'Carte des hôpitaux', en: 'Hospitals' } })],
			},
			'hopitaux',
			{ locale: 'fr' },
		)
		expect(accented.map((result) => result.id)).toEqual(['a'])
	})

	it('resolves the name in the interface language', () => {
		const fr = searchMapLayerSuggestions('cadastre', { locale: 'fr', kinds: TILES })[0]
		const en = searchMapLayerSuggestions('cadastre', { locale: 'en', kinds: TILES })[0]
		expect(fr?.draft.name).toContain('Plan Cadastral')
		expect(en?.draft.name).toContain('Cadastral Parcels')
	})

	it('lists the whole catalog for an empty query, without a cap', () => {
		const all = searchMapLayerSuggestions('', { locale: 'fr' })
		expect(all.length).toBe((rawSnapshot as Snapshot).entries.length)
		expect(all.length).toBeGreaterThan(20)
	})

	it('puts local sources first on a Lyon Périmètre for an empty query', () => {
		const all = searchMapLayerSuggestions('', { perimeter: LYON, locale: 'fr' })
		expect(all[0]?.draft.sourceLabel).toMatch(/Lyon/)
		expect(all[0]?.coverage).not.toBe('world')
		const tiles = searchMapLayerSuggestions('', { perimeter: LYON, locale: 'fr', kinds: TILES })
		expect(tiles[0]?.coverage).not.toBe('world')
	})

	it('filters by category', () => {
		const imagery = searchMapLayerSuggestions('', { locale: 'fr', category: 'imagery' })
		expect(imagery.length).toBeGreaterThan(0)
		expect(imagery.every((item) => item.category === 'imagery')).toBe(true)
		expect(countCatalogCategories(COMMITTED).map((c) => c.category)).toContain('imagery')
	})

	it('combines a keyword with a category', () => {
		const both = searchMapLayerSuggestions('cadastre', { locale: 'fr', category: 'admin' })
		expect(both.length).toBeGreaterThan(0)
		expect(
			searchMapLayerSuggestions('cadastre', { locale: 'fr', category: 'basemap' }),
		).toHaveLength(0)
	})
})

describe('searchSnapshot ranking', () => {
	const snapshot: Pick<Snapshot, 'entries'> = {
		entries: [
			entry({ id: 'world-b', priority: 5, names: { fr: 'Fond mondial', en: 'World' } }),
			entry({
				id: 'country-fr',
				countryIso: 'FR',
				bbox: [-5, 41, 9, 51],
				names: { fr: 'Fond France', en: 'France' },
			}),
			entry({
				id: 'city-lyon',
				bbox: [4.5, 45.5, 5.2, 46],
				names: { fr: 'Fond Lyon', en: 'Lyon' },
			}),
			entry({
				id: 'country-ch',
				countryIso: 'CH',
				bbox: [6, 45.8, 10.5, 47.8],
				names: { fr: 'Fond Suisse', en: 'Swiss' },
			}),
		],
	}

	it('lists sources covering the Périmètre first, smallest rectangle first', () => {
		const ids = searchSnapshot(snapshot, 'fond', { perimeter: LYON, locale: 'fr' }).map((r) => r.id)
		expect(ids).toEqual(['city-lyon', 'country-fr', 'world-b', 'country-ch'])
	})

	it('falls back to the catalog priority without Périmètre', () => {
		const ids = searchSnapshot(snapshot, 'fond', { locale: 'fr' }).map((r) => r.id)
		expect(ids[0]).toBe('world-b')
	})

	it('requires every typed word to match', () => {
		expect(searchSnapshot(snapshot, 'fond lyon', { locale: 'fr' }).map((r) => r.id)).toEqual([
			'city-lyon',
		])
	})

	it('labels the coverage', () => {
		const byId = Object.fromEntries(
			searchSnapshot(snapshot, 'fond', { locale: 'fr' }).map((r) => [r.id, r.coverage]),
		)
		expect(byId['world-b']).toBe('world')
		expect(byId['country-fr']).toBe('FR')
		expect(byId['city-lyon']).toBe('regional')
	})
})
