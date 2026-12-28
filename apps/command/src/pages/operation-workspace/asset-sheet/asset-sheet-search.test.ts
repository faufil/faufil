import { describe, expect, it } from 'vitest'

import { assetSheetSearchSchema } from './asset-sheet-search'

const ASSET_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7'

describe('assetSheetSearchSchema', () => {
	it('keeps a Moyen id and a known tab', () => {
		expect(assetSheetSearchSchema.parse({ asset: ASSET_ID, tab: 'now' })).toEqual({
			asset: ASSET_ID,
			tab: 'now',
		})
	})

	it('drops an unknown tab instead of failing the page', () => {
		expect(assetSheetSearchSchema.parse({ asset: ASSET_ID, tab: 'later' })).toEqual({
			asset: ASSET_ID,
			tab: undefined,
		})
	})

	it('drops a malformed Moyen id, which leaves the list open', () => {
		expect(assetSheetSearchSchema.parse({ asset: 'abc' }).asset).toBeUndefined()
	})

	it('accepts an address without a sheet', () => {
		expect(assetSheetSearchSchema.parse({})).toEqual({ asset: undefined, tab: undefined })
	})
})
