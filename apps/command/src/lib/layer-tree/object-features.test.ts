import { describe, expect, it } from 'vitest'

import { feature, layer } from './fixtures'
import { linkedLabelField } from './label-layers'
import { objectFeatures } from './object-features'
import { pointSquareImage } from './point-square-image'

function tree() {
	const root = { ...layer('root', null), styleRules: { label: { mode: 'name' as const } } }
	const child = layer('child', 'root')
	const muted = { ...layer('muted', 'root'), styleRules: { label: { mode: 'none' as const } } }
	const byAttribute = {
		...layer('by-attr', null),
		styleRules: { label: { mode: 'attribute' as const, attribute: 'code' } },
	}
	return {
		layers: [root, child, muted, byAttribute],
		features: [
			feature('a', 'child', 'Bassin Nord'),
			feature('b', 'muted', 'Citerne'),
			{ ...feature('c', 'by-attr', 'Poteau'), properties: { code: 'P12' } },
			feature('d', 'by-attr', 'Sans code'),
		],
		sources: [],
	}
}

const options = { selectedId: 'a', hiddenId: null }

describe('objectFeatures', () => {
	it('labels each Objet with the rule its Calque inherits', () => {
		const byId = new Map(
			objectFeatures(tree(), {}, options).map((f) => [f.properties.id, f.properties]),
		)
		expect(byId.get('a')).toMatchObject({ label: 'Bassin Nord', selected: true })
		expect(byId.get('b')?.label).toBeUndefined()
		expect(byId.get('c')?.label).toBe('P12')
		// No value for the attribute: no label, and no error.
		expect(byId.get('d')).not.toHaveProperty('label')
	})

	it('keeps points in the collection, with their style, and leaves out the Objet being edited', () => {
		const features = objectFeatures(tree(), {}, { selectedId: null, hiddenId: 'b' })
		expect(features.map((f) => f.properties.id)).toEqual(['a', 'c', 'd'])
		expect(features[0]).toMatchObject({
			geometry: { type: 'Point' },
			properties: { color: '#3b82f6', width: 2, fillOpacity: 0.2, selected: false },
		})
	})
})

describe('linkedLabelField', () => {
	it('reads the attribute, the usual name attributes, or nothing', () => {
		expect(linkedLabelField({ mode: 'none' })).toBeNull()
		expect(linkedLabelField({ mode: 'attribute', attribute: 'pop' })).toEqual([
			'to-string',
			['coalesce', ['get', 'pop'], ''],
		])
		expect(JSON.stringify(linkedLabelField({ mode: 'name' }))).toContain('["get","nom"]')
	})
})

describe('pointSquareImage', () => {
	it('is opaque inside the square and fades out around it (signed distance)', () => {
		const { width, height, data } = pointSquareImage()
		const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3] ?? 0
		const center = width / 2
		expect(width).toBe(height)
		expect(alpha(center, center)).toBe(255)
		expect(alpha(0, 0)).toBe(0)
		// Just outside the edge, still above zero so a halo can be drawn.
		expect(alpha(center + 6, center)).toBeGreaterThan(0)
		expect(alpha(center + 6, center)).toBeLessThan(192)
	})
})
