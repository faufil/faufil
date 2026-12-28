import { ICON_POINT_RADIUS, type IconRule } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { feature, layer } from './fixtures'
import { objectFeatures } from './object-features'

describe('objectFeatures, icon by attribute', () => {
	const icon: IconRule = {
		mode: 'classes',
		attribute: 'type',
		classes: [
			{ value: 'hôpital', icon: 'Hospital' },
			{ value: 'parking', icon: 'ParkingCircle' },
			{ value: 'restaurant', icon: 'Utensils' },
			{ value: 'gare', icon: null },
			{ value: 'ancien', icon: 'IconRemovedSince' },
		],
		other: null,
	}
	const tree = {
		layers: [{ ...layer('sites', null), styleRules: { icon } }, layer('sub', 'sites')],
		features: ['hôpital', 'parking', 'restaurant', 'gare', 'ancien'].map((type) => ({
			...feature(type, 'sub'),
			properties: { type },
		})),
		sources: [],
	}
	const byId = () =>
		new Map(
			objectFeatures(tree, {}, { selectedId: null, hiddenId: null }).map((entry) => [
				entry.properties.id,
				entry.properties,
			]),
		)

	it('gives each class its icon, in a disc wide enough to read it', () => {
		const shown = byId()
		expect(shown.get('hôpital')).toMatchObject({ icon: 'Hospital', radius: ICON_POINT_RADIUS })
		expect(shown.get('parking')?.icon).toBe('ParkingCircle')
		expect(shown.get('restaurant')?.icon).toBe('Utensils')
	})

	it('a value without an icon keeps the simple square', () => {
		const gare = byId().get('gare')
		expect(gare).not.toHaveProperty('icon')
		expect(gare).not.toHaveProperty('radius')
	})

	it('an icon removed from the catalog leaves the simple square', () => {
		const ancien = byId().get('ancien')
		expect(ancien).not.toHaveProperty('icon')
		expect(ancien).not.toHaveProperty('radius')
	})
})
