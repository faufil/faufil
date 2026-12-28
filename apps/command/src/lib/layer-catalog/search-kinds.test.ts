import { isValidMapLayerUrlTemplate } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { countCatalogCategories } from './catalog-load'
import { searchSnapshot } from './search'
import { type Snapshot, type SnapshotEntry, normalizeSearchText } from './snapshot'
import rawSnapshot from './snapshot.json'

// The catalog by kind: what it covers, and what each user may add.
function entry(id: string, category: string): SnapshotEntry {
	return {
		id,
		type: 'xyz',
		category,
		countryIso: null,
		bbox: [-180, -85, 180, 85],
		priority: 0,
		license: 'ODbL-1.0',
		names: { fr: id, en: id },
		searchText: normalizeSearchText(id),
		kind: 'raster-tiles',
		draft: {
			sourceLabel: 'X',
			urlTemplate: 'https://example.org/{z}/{x}/{y}.png',
			attribution: '© X',
		},
	}
}

describe('committed snapshot coverage', () => {
	const snapshot = rawSnapshot as Snapshot

	// Every catalog type but the three listed in the PR. The catalog's TMS
	// rows all belong to the excluded ELI family (convert.test.ts covers TMS).
	it('covers the vector and raster types of the catalog', () => {
		const types = new Set(snapshot.entries.map((item) => item.type))
		for (const type of [
			'xyz',
			'wmts',
			'wms',
			'arcgismapserver',
			'geojson',
			'wfs',
			'overpass',
			'arcgisfeatureserver',
			'fgb',
			'archive',
		]) {
			expect(types, type).toContain(type)
		}
	})
})

describe('kinds a user may add', () => {
	const snapshot: Pick<Snapshot, 'entries'> = {
		entries: [
			entry('tiles', 'basemap'),
			{
				...entry('vector', 'admin'),
				kind: 'vector-source',
				draft: {
					sourceLabel: 'X',
					attribution: '© X',
					source: { format: 'geojson', url: 'https://example.org/a.geojson' },
				},
			},
		],
	}

	it('keeps only the allowed kinds, in the results and the category counts', () => {
		const kinds = ['vector-source'] as const
		expect(searchSnapshot(snapshot, '', { locale: 'fr', kinds }).map((r) => r.id)).toEqual([
			'vector',
		])
		expect(countCatalogCategories(snapshot, kinds)).toEqual([{ category: 'admin', count: 1 }])
		expect(countCatalogCategories(snapshot)).toEqual([
			{ category: 'admin', count: 1 },
			{ category: 'basemap', count: 1 },
		])
	})
})

describe('committed snapshot guard', () => {
	const snapshot = rawSnapshot as Snapshot

	it('only holds drafts the validator accepts', () => {
		expect(snapshot.entries.length).toBeGreaterThan(0)
		for (const item of snapshot.entries) {
			if (item.kind === 'raster-tiles') {
				expect(isValidMapLayerUrlTemplate(item.draft.urlTemplate), item.id).toBe(true)
				expect(item.draft.urlTemplate).not.toContain('{time}')
			} else if (item.draft.source.format !== 'overpass') {
				expect(item.draft.source.url, item.id).toMatch(/^https:\/\//)
			}
			expect(item.draft.attribution.length, item.id).toBeGreaterThan(0)
			expect(item.draft.sourceLabel.length, item.id).toBeGreaterThan(0)
		}
	})

	it('holds no generated OSM ELI family', () => {
		for (const item of snapshot.entries) expect(item.id).not.toMatch(/-eli-/)
	})
})
