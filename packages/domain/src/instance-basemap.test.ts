import { describe, expect, it } from 'vitest'

import { buildBasemapOptions } from './basemap'
import { defaultBasemapId, isThirdPartyBasemap, shownBasemapId } from './instance-basemap'

// An instance that serves its own style opens on it, falls back to it,
// and flags every other basemap as fetched from a third party.
describe('defaultBasemapId', () => {
	it('is « Sobre » without an instance style', () => {
		expect(defaultBasemapId(false)).toBe('positron')
	})

	it('is « Rues » when the instance serves its own style', () => {
		expect(defaultBasemapId(true)).toBe('streets')
	})
})

describe('isThirdPartyBasemap', () => {
	it('flags nothing without an instance style', () => {
		for (const { id } of buildBasemapOptions('field.map')) {
			expect(isThirdPartyBasemap(id, false)).toBe(false)
		}
	})

	it('flags every basemap but « Rues » when the instance serves its own style', () => {
		const flagged = buildBasemapOptions('field.map')
			.map(({ id }) => id)
			.filter((id) => isThirdPartyBasemap(id, true))
		expect(flagged).not.toContain('streets')
		expect(flagged).toHaveLength(7)
	})
})

describe('shownBasemapId', () => {
	it('shows the chosen basemap while it loads', () => {
		expect(shownBasemapId('positron', null, true)).toBe('positron')
	})

	it('shows « Rues » once the chosen basemap failed on an instance with its own style', () => {
		expect(shownBasemapId('positron', 'positron', true)).toBe('streets')
	})

	it('keeps the chosen basemap without an instance style: there is nothing to fall back on', () => {
		expect(shownBasemapId('positron', 'positron', false)).toBe('positron')
	})

	it('shows a newly chosen basemap even though an earlier one failed', () => {
		expect(shownBasemapId('satellite', 'positron', true)).toBe('satellite')
	})
})
