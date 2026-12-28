import { describe, expect, it } from 'vitest'

import { type BasemapId, buildBasemapOptions } from './basemap'

// Eight basemaps (was three), same ids/order shared by both apps.
describe('buildBasemapOptions', () => {
	it('returns all eight basemaps, in the curated order', () => {
		const ids = buildBasemapOptions('workspace.map').map((option) => option.id)
		expect(ids).toEqual([
			'streets',
			'positron',
			'dark',
			'satellite',
			'topo',
			'ign-plan',
			'ign-ortho',
			'hot',
		] satisfies BasemapId[])
	})

	it('namespaces every label key under the given i18n prefix', () => {
		const options = buildBasemapOptions('field.map')
		for (const option of options) {
			expect(option.labelKey.startsWith('field.map.basemap')).toBe(true)
		}
	})
})
