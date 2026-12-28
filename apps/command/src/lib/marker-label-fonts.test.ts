import { describe, expect, it } from 'vitest'

import { ASSET_LABEL_FONT, POI_LABEL_FONT } from './marker-label-fonts'

describe('marker label fonts', () => {
	it('measures a Moyen name in bold Lato, the weight Lato renders for font-semibold', () => {
		expect(ASSET_LABEL_FONT).toBe('700 12px "Lato", sans-serif')
	})

	it('measures a POI name in regular Lato', () => {
		expect(POI_LABEL_FONT).toBe('400 12px "Lato", sans-serif')
	})
})
