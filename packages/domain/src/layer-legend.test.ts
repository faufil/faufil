import { describe, expect, it } from 'vitest'

import type { LayerAttribute } from './layer-attributes'
import { type LegendInput, layerLegend } from './layer-legend'
import type { LayerStyleRules } from './layer-style-rules'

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

function point(layerId: string, properties: Record<string, string>, color: string | null = null) {
	return {
		layerId,
		properties,
		color,
		strokeWidth: null,
		fillOpacity: null,
		geometry: { type: 'Point' },
	}
}

const TYPE_CLASSES: LayerStyleRules = {
	color: {
		mode: 'classes',
		attribute: 'type',
		classes: [
			{ value: 'Citerne', color: '#0f766e' },
			{ value: 'Poteau', color: '#a16207' },
		],
		other: '#555555',
	},
}

function legend(input: Partial<LegendInput> & Pick<LegendInput, 'layers'>) {
	return layerLegend({ features: [], layerId: 'root', ...input })
}

describe('layerLegend', () => {
	it('gives nothing for a fixed style', () => {
		expect(legend({ layers: [node('root', null, { color: '#7c3aed' })] })).toEqual([])
	})

	it('lists the color classes, with « Autres » and « Sans valeur » only when an Objet falls in them', () => {
		const layers = [node('root', null, { styleRules: TYPE_CLASSES, color: '#7c3aed' })]
		const onlyListed = legend({ layers, features: [point('root', { type: 'Citerne' })] })
		expect(onlyListed).toEqual([
			{
				kind: 'list',
				attribute: 'type',
				entries: [
					{ label: { kind: 'value', value: 'Citerne' }, color: '#0f766e', icon: undefined },
					{ label: { kind: 'value', value: 'Poteau' }, color: '#a16207', icon: undefined },
				],
			},
		])
		const all = legend({
			layers,
			features: [point('root', { type: 'Bassin' }), point('root', {})],
		})
		expect(all[0]?.kind === 'list' && all[0].entries.map((entry) => entry.label.kind)).toEqual([
			'value',
			'value',
			'other',
			'none',
		])
		const tail = all[0]?.kind === 'list' ? all[0].entries.slice(2) : []
		expect(tail.map((entry) => entry.color)).toEqual(['#555555', '#7c3aed'])
	})

	it('follows a class changed in the style, with nothing recomputed', () => {
		const changed: LayerStyleRules = {
			color: {
				mode: 'classes',
				attribute: 'type',
				classes: [{ value: 'Citerne', color: '#123456' }],
				other: '#555555',
			},
		}
		const [block] = legend({ layers: [node('root', null, { styleRules: changed })] })
		expect(block?.kind === 'list' && block.entries).toEqual([
			{ label: { kind: 'value', value: 'Citerne' }, color: '#123456', icon: undefined },
		])
	})

	it('shows nothing on a sub-Calque that inherits the style', () => {
		const layers = [node('root', null, { styleRules: TYPE_CLASSES }), node('child', 'root')]
		expect(legend({ layers, layerId: 'child' })).toEqual([])
		expect(legend({ layers })).toHaveLength(1)
	})

	it('counts only the Objets that follow the rule', () => {
		const layers = [
			node('root', null, { styleRules: TYPE_CLASSES }),
			node('own', 'root', { color: '#222222' }),
		]
		const features = [
			// Its sub-Calque has its own fixed color, which stops the classes.
			point('own', { type: 'Bassin' }),
			// Its own color, set by hand, wins over the class.
			point('root', {}, '#333333'),
		]
		const [block] = legend({ layers, features })
		expect(block?.kind === 'list' && block.entries).toHaveLength(2)
	})

	it('merges color and icon classes of the same attribute into one list', () => {
		const layers = [
			node('root', null, {
				styleRules: {
					...TYPE_CLASSES,
					icon: {
						mode: 'classes',
						attribute: 'type',
						classes: [
							{ value: 'Citerne', icon: 'Droplet' },
							{ value: 'Poteau', icon: null },
						],
						other: null,
					},
				},
			}),
		]
		const blocks = legend({ layers })
		expect(blocks).toHaveLength(1)
		expect(blocks[0]?.kind === 'list' && blocks[0].entries.map((entry) => entry.icon)).toEqual([
			'Droplet',
			null,
		])
	})

	it('keeps the icon apart when it follows another attribute', () => {
		const layers = [
			node('root', null, {
				color: '#7c3aed',
				styleRules: {
					...TYPE_CLASSES,
					icon: {
						mode: 'classes',
						attribute: 'etat',
						classes: [{ value: 'OK', icon: 'Droplet' }],
						other: null,
					},
				},
			}),
		]
		const blocks = legend({ layers })
		expect(blocks.map((block) => block.attribute)).toEqual(['type', 'etat'])
		expect(blocks[1]?.kind === 'list' && blocks[1].entries[0]).toEqual({
			label: { kind: 'value', value: 'OK' },
			color: '#7c3aed',
			icon: 'Droplet',
		})
	})

	it('lists the steps of a number attribute, lightest first', () => {
		const layers = [
			node('root', null, {
				styleRules: {
					color: {
						mode: 'steps',
						attribute: 'nids',
						ramp: 'violet',
						breaks: [0, 15, 33],
						count: 2,
					},
				},
			}),
		]
		const [block] = legend({ layers, features: [point('root', { nids: 'n/a' })] })
		expect(block).toEqual({
			kind: 'list',
			attribute: 'nids',
			entries: [
				{ label: { kind: 'range', from: 0, to: 15 }, color: '#e9e3f5' },
				{ label: { kind: 'range', from: 15, to: 33 }, color: '#3f2a70' },
				{ label: { kind: 'none' }, color: '#3b82f6' },
			],
		})
	})

	it('gives a gradient its two bounds, and opacity steps the fixed color', () => {
		const layers = [
			node('root', null, {
				color: '#7c3aed',
				fillOpacity: 40,
				styleRules: {
					color: { mode: 'gradient', attribute: 'n', ramp: 'violet', min: 1, max: 9 },
					opacity: { mode: 'steps', attribute: 'n', from: 10, to: 90, breaks: [1, 5, 9], count: 2 },
				},
			}),
		]
		const [gradient, opacity] = legend({ layers })
		expect(gradient).toMatchObject({
			kind: 'gradient',
			min: 1,
			max: 9,
			from: { color: '#e9e3f5' },
			to: { color: '#3f2a70' },
			none: null,
		})
		expect(opacity?.kind === 'list' && opacity.entries.map((entry) => entry.opacity)).toEqual([
			10, 90,
		])
	})

	it('draws three reference discs for the size', () => {
		const layers = [
			node('root', null, {
				styleRules: {
					size: { mode: 'attribute', attribute: 'capacite', minRadius: 5, maxRadius: 22, max: 400 },
				},
			}),
		]
		const [block] = legend({ layers })
		expect(block).toEqual({
			kind: 'sizes',
			attribute: 'capacite',
			discs: [
				{ value: 25, radius: 5.5 },
				{ value: 100, radius: 11 },
				{ value: 400, radius: 22 },
			],
		})
	})

	it('reads « Autres » of a Calque lié from its metadata, never « Sans valeur »', () => {
		const layers = [node('root', null, { styleRules: TYPE_CLASSES })]
		const attribute: LayerAttribute = {
			key: 'type',
			kind: 'text',
			values: ['Citerne', 'Poteau'],
			min: null,
			max: null,
			truncated: false,
		}
		const listed = legend({ layers, linkedAttributes: [attribute] })
		expect(listed[0]?.kind === 'list' && listed[0].entries).toHaveLength(2)
		const more = legend({ layers, linkedAttributes: [{ ...attribute, values: ['Bassin'] }] })
		expect(more[0]?.kind === 'list' && more[0].entries.at(-1)?.label).toEqual({ kind: 'other' })
	})
})
