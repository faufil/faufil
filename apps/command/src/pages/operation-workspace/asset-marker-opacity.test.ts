import { describe, expect, it } from 'vitest'

import { resolveAssetMarkerOpacity } from './asset-marker-opacity'

describe('resolveAssetMarkerOpacity (staleness stops dimming the marker)', () => {
	it('renders a stale Moyen at full opacity — staleness is the most interesting case, not the least', () => {
		expect(resolveAssetMarkerOpacity(false)).toBe(1)
	})

	it('renders a non-attenuated Moyen at full opacity regardless of anything else', () => {
		expect(resolveAssetMarkerOpacity(undefined)).toBe(1)
	})

	it('keeps the 0.4 out-of-focus dimming for an attenuated Moyen', () => {
		expect(resolveAssetMarkerOpacity(true)).toBe(0.4)
	})
})
