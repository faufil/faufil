import { describe, expect, it } from 'vitest'

import {
	attributesFromTilestats,
	collectLayerAttributes,
	parseAttributeNumber,
} from './layer-attributes'
import { type LayerStyleRules, featureLabel, resolveStyleRule } from './layer-style-rules'

function node(id: string, parentLayerId: string | null, styleRules: LayerStyleRules | null = null) {
	return { id, parentLayerId, styleRules }
}

describe('resolveStyleRule', () => {
	it('a sub-Calque without a rule follows its parent, at any depth', () => {
		const layers = [
			node('root', null, { label: { mode: 'attribute', attribute: 'nom' } }),
			node('child', 'root'),
			node('grandchild', 'child', {}),
		]
		expect(resolveStyleRule(layers, 'grandchild', 'label')).toEqual({
			mode: 'attribute',
			attribute: 'nom',
		})
	})

	it('« Aucune » on the sub-Calque stops the inheritance', () => {
		const layers = [
			node('root', null, { label: { mode: 'name' } }),
			node('child', 'root', { label: { mode: 'none' } }),
			node('grandchild', 'child'),
		]
		expect(resolveStyleRule(layers, 'child', 'label')).toEqual({ mode: 'none' })
		expect(resolveStyleRule(layers, 'grandchild', 'label')).toEqual({ mode: 'none' })
	})

	it('the Objet override wins, and nothing set anywhere is the fixed value', () => {
		const layers = [node('root', null, { label: { mode: 'name' } }), node('bare', null)]
		expect(resolveStyleRule(layers, 'root', 'label', { label: { mode: 'none' } })).toEqual({
			mode: 'none',
		})
		expect(resolveStyleRule(layers, 'bare', 'label')).toEqual({ mode: 'none' })
		expect(resolveStyleRule(layers, 'missing', 'label')).toEqual({ mode: 'none' })
	})

	it('survives a cycle in corrupt data', () => {
		const layers = [node('a', 'b'), node('b', 'a')]
		expect(resolveStyleRule(layers, 'a', 'label')).toEqual({ mode: 'none' })
	})
})

describe('featureLabel', () => {
	const feature = { name: 'Bassin Nord', properties: { nom: 'BN', vide: '  ' } }

	it('shows the name or the attribute value', () => {
		expect(featureLabel({ mode: 'name' }, feature)).toBe('Bassin Nord')
		expect(featureLabel({ mode: 'attribute', attribute: 'nom' }, feature)).toBe('BN')
	})

	it('an Objet without the attribute, or with an empty one, has no label', () => {
		expect(featureLabel({ mode: 'attribute', attribute: 'absent' }, feature)).toBeNull()
		expect(featureLabel({ mode: 'attribute', attribute: 'vide' }, feature)).toBeNull()
		expect(featureLabel({ mode: 'name' }, { name: '', properties: {} })).toBeNull()
		expect(featureLabel({ mode: 'none' }, feature)).toBeNull()
	})
})

describe('parseAttributeNumber', () => {
	it('reads a comma or a dot as the decimal separator', () => {
		expect(parseAttributeNumber('12,4')).toBe(12.4)
		expect(parseAttributeNumber(' 12.4 ')).toBe(12.4)
		expect(parseAttributeNumber('-3')).toBe(-3)
		expect(parseAttributeNumber('1e3')).toBe(1000)
	})

	it('anything else is not a number', () => {
		for (const value of ['', ' ', 'abc', '12 m', '1,2,3', '0x10', 'Infinity']) {
			expect(parseAttributeNumber(value)).toBeNull()
		}
	})
})

describe('collectLayerAttributes', () => {
	const layers = [
		{ id: 'root', parentLayerId: null },
		{ id: 'child', parentLayerId: 'root' },
		{ id: 'other', parentLayerId: null },
	]
	const features: { layerId: string; properties: Record<string, string> }[] = [
		{ layerId: 'root', properties: { type: 'Citerne', capacite: '12,4' } },
		{ layerId: 'child', properties: { type: 'Poteau', capacite: '400' } },
		{ layerId: 'child', properties: { type: 'Citerne', capacite: '' } },
		{ layerId: 'other', properties: { secret: 'x' } },
	]

	it('lists the attributes of the Calque and its sub-Calques, with nature and values', () => {
		const attributes = collectLayerAttributes(layers, features, 'root')
		expect(attributes).toEqual(
			[
				{ key: 'type', kind: 'text', values: ['Citerne', 'Poteau'], min: null, max: null },
				{ key: 'capacite', kind: 'number', values: ['12,4', '400'], min: 12.4, max: 400 },
			].map((attribute) => ({ ...attribute, truncated: false })),
		)
	})

	it('one non-numeric value makes the attribute a text', () => {
		const mixed = [...features, { layerId: 'root', properties: { capacite: 'inconnue' } }]
		const capacite = collectLayerAttributes(layers, mixed, 'root').find((a) => a.key === 'capacite')
		expect(capacite).toMatchObject({ kind: 'text', min: null, max: null })
	})

	it('an attribute with only empty values is a text', () => {
		const empty = [{ layerId: 'root', properties: { note: '' } }]
		expect(collectLayerAttributes(layers, empty, 'root')).toEqual([
			{ key: 'note', kind: 'text', values: [], min: null, max: null, truncated: false },
		])
	})
})

describe('attributesFromTilestats', () => {
	it('merges the attributes of every source layer of the PMTiles metadata', () => {
		const metadata = {
			tilestats: {
				layers: [
					{
						layer: 'a',
						attributes: [
							{ attribute: 'nom', type: 'string', values: ['X', 'Y'] },
							{ attribute: 'pop', type: 'number', values: [1, 5], min: 1, max: 5 },
						],
					},
					{
						layer: 'b',
						attributes: [{ attribute: 'pop', type: 'number', values: [9], min: 0, max: 9 }],
					},
				],
			},
		}
		expect(attributesFromTilestats(metadata)).toEqual(
			[
				{ key: 'nom', kind: 'text', values: ['X', 'Y'], min: null, max: null },
				{ key: 'pop', kind: 'number', values: ['1', '5', '9'], min: 0, max: 9 },
			].map((attribute) => ({ ...attribute, truncated: false })),
		)
	})

	it('reads nothing from metadata without tilestats', () => {
		expect(attributesFromTilestats({})).toEqual([])
		expect(attributesFromTilestats(null)).toEqual([])
	})
})
