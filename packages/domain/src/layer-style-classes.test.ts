import { describe, expect, it } from 'vitest'

import { attributesFromTilestats, collectLayerAttributes } from './layer-attributes'
import type { ColorRule, OpacityRule } from './layer-class-rules'
import {
	buildColorClasses,
	buildOpacityClasses,
	matchClass,
	resolveClassRule,
	resolveObjectStyle,
} from './layer-style-classes'
import type { LayerStyleRules } from './layer-style-rules'

const PALETTE = [
	'#111111',
	'#222222',
	'#333333',
	'#444444',
	'#555555',
	'#666666',
	'#777777',
	'#888888',
]

function node(
	id: string,
	parentLayerId: string | null,
	extra: { styleRules?: LayerStyleRules; color?: string; fillOpacity?: number } = {},
) {
	return {
		id,
		parentLayerId,
		styleRules: extra.styleRules ?? null,
		color: extra.color ?? null,
		strokeWidth: null,
		fillOpacity: extra.fillOpacity ?? null,
	}
}

function object(layerId: string, properties: Record<string, string>, color: string | null = null) {
	return { layerId, properties, color, strokeWidth: null, fillOpacity: null }
}

const BY_TYPE: ColorRule = {
	mode: 'classes',
	attribute: 'type',
	classes: [
		{ value: 'Citerne', color: '#0f766e' },
		{ value: 'Poteau', color: '#9a5b0f' },
		{ value: 'Bassin', color: '#2563eb' },
	],
	other: '#a8a29e',
}

describe('buildColorClasses', () => {
	it('ten values give eight classes, the most frequent first', () => {
		const values = Array.from({ length: 10 }, (_, i) => `v${i}`)
		const classes = buildColorClasses(values, [], PALETTE)
		expect(classes.map((entry) => entry.value)).toEqual(values.slice(0, 8))
		expect(new Set(classes.map((entry) => entry.color)).size).toBe(8)
	})

	it('« Recalculer » keeps the colors chosen by hand and does not reuse them', () => {
		const known = [
			{ value: 'Poteau', color: '#dc2626' },
			{ value: 'Citerne', color: PALETTE[0] as string },
		]
		const classes = buildColorClasses(['Citerne', 'Bassin', 'Poteau', 'Puits'], known, PALETTE)
		expect(classes).toEqual([
			{ value: 'Citerne', color: PALETTE[0] },
			{ value: 'Bassin', color: PALETTE[1] },
			{ value: 'Poteau', color: '#dc2626' },
			{ value: 'Puits', color: PALETTE[2] },
		])
	})
})

describe('buildOpacityClasses', () => {
	it('a new class starts at the fixed opacity, a known one keeps its own', () => {
		expect(buildOpacityClasses(['a', 'b'], [{ value: 'b', opacity: 10 }], 60)).toEqual([
			{ value: 'a', opacity: 60 },
			{ value: 'b', opacity: 10 },
		])
	})
})

describe('matchClass', () => {
	it('a class, « Autres », or « Sans valeur »', () => {
		expect(matchClass(BY_TYPE, { type: 'Poteau' })).toBe(1)
		expect(matchClass(BY_TYPE, { type: 'Puits' })).toBe('other')
		expect(matchClass(BY_TYPE, { type: '  ' })).toBe('none')
		expect(matchClass(BY_TYPE, {})).toBe('none')
	})
})

describe('resolveObjectStyle', () => {
	const layers = [
		node('root', null, { color: '#6d4bb0', styleRules: { color: BY_TYPE } }),
		node('child', 'root'),
	]

	it('three values give three colors, inherited by a sub-Calque', () => {
		const colors = ['Citerne', 'Poteau', 'Bassin'].map(
			(type) => resolveObjectStyle(layers, object('child', { type })).color,
		)
		expect(colors).toEqual(['#0f766e', '#9a5b0f', '#2563eb'])
	})

	it('a later value goes in « Autres », no value takes the fixed color', () => {
		expect(resolveObjectStyle(layers, object('root', { type: 'Puits' })).color).toBe('#a8a29e')
		expect(resolveObjectStyle(layers, object('root', {})).color).toBe('#6d4bb0')
	})

	it('a color set by hand on the Objet wins', () => {
		expect(resolveObjectStyle(layers, object('root', { type: 'Citerne' }, '#7c6a0a')).color).toBe(
			'#7c6a0a',
		)
	})

	it('a sub-Calque with its own fixed color or « Fixe » stops the classes', () => {
		const tree = [
			...layers,
			node('own', 'root', { color: '#2f6b3a' }),
			node('fixed', 'root', { styleRules: { color: { mode: 'fixed' } } }),
		]
		expect(resolveObjectStyle(tree, object('own', { type: 'Citerne' })).color).toBe('#2f6b3a')
		expect(resolveObjectStyle(tree, object('fixed', { type: 'Citerne' })).color).toBe('#6d4bb0')
		expect(resolveClassRule(tree, 'own', 'color')).toEqual({ mode: 'fixed' })
	})

	it('opacity by class is independent of the color', () => {
		const byState: OpacityRule = {
			mode: 'classes',
			attribute: 'etat',
			classes: [{ value: 'hors service', opacity: 10 }],
			other: 80,
		}
		const tree = [
			node('l', null, { fillOpacity: 50, styleRules: { color: BY_TYPE, opacity: byState } }),
		]
		expect(
			resolveObjectStyle(tree, object('l', { type: 'Citerne', etat: 'hors service' })),
		).toEqual({ color: '#0f766e', strokeWidth: 2, fillOpacity: 10 })
		expect(resolveObjectStyle(tree, object('l', { type: 'Citerne', etat: 'ok' })).fillOpacity).toBe(
			80,
		)
		expect(resolveObjectStyle(tree, object('l', { type: 'Citerne' })).fillOpacity).toBe(50)
	})
})

describe('truncated values', () => {
	it('GDAL lists fewer values than it counts: « Trop de valeurs »', () => {
		const metadata = {
			tilestats: {
				layers: [
					{
						attributes: [
							{ attribute: 'nom', type: 'string', count: 250, values: ['a', 'b'] },
							{ attribute: 'type', type: 'string', count: 2, values: ['x', 'y'] },
						],
					},
				],
			},
		}
		const [nom, type] = attributesFromTilestats(metadata)
		expect(nom?.truncated).toBe(true)
		expect(type?.truncated).toBe(false)
	})

	it('Objets: only past a hundred distinct values', () => {
		const features = Array.from({ length: 101 }, (_, i) => ({
			layerId: 'l',
			properties: { nom: `n${i}`, type: 'x' },
		}))
		const attributes = collectLayerAttributes([{ id: 'l', parentLayerId: null }], features, 'l')
		expect(attributes.find((entry) => entry.key === 'nom')?.truncated).toBe(true)
		expect(attributes.find((entry) => entry.key === 'type')?.truncated).toBe(false)
	})
})
