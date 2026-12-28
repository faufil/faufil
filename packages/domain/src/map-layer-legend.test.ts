import { describe, expect, it } from 'vitest'

import { createMapLayerTemplateInputSchema, updateMapLayerInputSchema } from './map-layer'
import { INVALID_MAP_LAYER_LEGEND_URL, withNormalizedLegendUrl } from './map-layer-legend'

// The legend address follows the tile address rule: https only.
describe('legendUrl', () => {
	const base = {
		organizationId: '018f5b8a-0000-7000-8000-000000000001',
		name: 'Densité',
		sourceLabel: 'NASA',
		urlTemplate: 'https://gibs.test/{z}/{y}/{x}.png',
		attribution: 'NASA',
		defaultOpacity: 80,
	}

	it('accepts an https address, an empty one, or none', () => {
		for (const legendUrl of ['https://gibs.test/legend.png', '', null, undefined]) {
			expect(createMapLayerTemplateInputSchema.safeParse({ ...base, legendUrl }).success).toBe(true)
		}
	})

	it('rejects a non-https address with the sentinel message', () => {
		for (const legendUrl of ['http://gibs.test/legend.png', 'javascript:alert(1)', 'legend.png']) {
			const result = updateMapLayerInputSchema.safeParse({
				id: '018f5b8a-0000-7000-8000-000000000003',
				legendUrl,
			})
			expect(result.success).toBe(false)
			if (!result.success)
				expect(result.error.issues[0]?.message).toBe(INVALID_MAP_LAYER_LEGEND_URL)
		}
	})

	it('rejects an address longer than 2048 characters', () => {
		const legendUrl = `https://gibs.test/${'a'.repeat(2048)}`
		expect(createMapLayerTemplateInputSchema.safeParse({ ...base, legendUrl }).success).toBe(false)
	})

	it('stores an empty address as null and leaves an absent one alone', () => {
		expect(withNormalizedLegendUrl({ id: 'x', legendUrl: '' })).toEqual({
			id: 'x',
			legendUrl: null,
		})
		const withoutLegend: { id: string; legendUrl?: string | null } = { id: 'x' }
		expect(withNormalizedLegendUrl(withoutLegend)).toEqual({ id: 'x' })
	})
})
