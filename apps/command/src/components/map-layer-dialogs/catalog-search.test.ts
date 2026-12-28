import { expect, it } from 'vitest'

import { searchSnapshot } from '@/lib/layer-catalog/search'

import { LYON } from './add-layer-dialog.test-kit'
import { FULL_CATALOG, SEARCHED, SHORT_CATALOG } from './catalog-search.test-kit'

// The short catalog gives the same cards as the full one for each search.
it('finds the same sources in the short test catalog', () => {
	expect(SHORT_CATALOG.entries.length).toBeLessThan(60)
	for (const query of SEARCHED) {
		for (const perimeter of [null, LYON]) {
			const ids = (catalog: typeof FULL_CATALOG) =>
				searchSnapshot(catalog, query, { locale: 'fr', perimeter }).map((item) => item.id)
			expect(ids(SHORT_CATALOG)).toEqual(ids(FULL_CATALOG))
		}
	}
})
