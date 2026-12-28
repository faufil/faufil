import { describe, expect, it } from 'vitest'

import { feature, layer } from './fixtures'
import { objectFeatures } from './object-features'

describe('objectFeatures, size by attribute', () => {
	const size = {
		mode: 'attribute' as const,
		attribute: 'capacite',
		minRadius: 5,
		maxRadius: 22,
		max: 400,
	}
	const sized = () => ({
		layers: [{ ...layer('sized', null), styleRules: { size } }, layer('sub', 'sized')],
		features: [
			{ ...feature('big', 'sub'), properties: { capacite: '400' } },
			{ ...feature('small', 'sub'), properties: { capacite: '25' } },
			feature('none', 'sized'),
			{
				...feature('zone', 'sized'),
				properties: { capacite: '400' },
				geometry: {
					type: 'Polygon' as const,
					coordinates: [
						[
							[0, 0],
							[1, 0],
							[1, 1],
							[0, 0],
						] as [number, number][],
					],
				},
			},
		],
		sources: [],
	})

	it('gives each point of the Calque and its sub-Calques a radius; a polygon gets none', () => {
		const byId = new Map(
			objectFeatures(sized(), {}, { selectedId: null, hiddenId: null }).map((f) => [
				f.properties.id,
				f.properties,
			]),
		)
		expect(byId.get('big')?.radius).toBe(22)
		expect(byId.get('small')?.radius).toBe(5.5)
		expect(byId.get('none')?.radius).toBe(5)
		expect(byId.get('zone')).not.toHaveProperty('radius')
	})

	it('a point under « Fixe » has no radius and stays a square', () => {
		const fixed = { layers: [layer('plain', null)], features: [feature('p', 'plain')], sources: [] }
		const [first] = objectFeatures(fixed, {}, { selectedId: null, hiddenId: null })
		expect(first?.properties).not.toHaveProperty('radius')
	})
})
