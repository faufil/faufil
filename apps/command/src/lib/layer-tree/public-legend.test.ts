import { DEFAULT_LAYER_STYLE } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { sampleTree } from './fixtures'
import { publicLegendRows } from './public-legend'

describe('publicLegendRows', () => {
	it('lists Calques and Sources in tree order, without the Objets', () => {
		const rows = publicLegendRows(sampleTree())
		expect(rows.map((row) => `${row.kind}:${row.name}:${row.depth}`)).toEqual([
			'layer:Comptage:0',
			'layer:Secteurs:1',
			'layer:Accès:1',
			'layer:Fonds:0',
			'tiles:Photo aérienne:1',
			'tiles:Limites:0',
		])
	})

	it('gives each Calque its inherited color', () => {
		const tree = sampleTree()
		tree.layers[0] = { ...tree.layers[0], color: '#7c3aed' }
		const colors = Object.fromEntries(
			publicLegendRows(tree).flatMap((row) => (row.kind === 'layer' ? [[row.id, row.color]] : [])),
		)
		expect(colors).toEqual({
			A: '#7c3aed',
			A1: '#7c3aed',
			A2: '#7c3aed',
			B: DEFAULT_LAYER_STYLE.color,
		})
	})

	it('leaves out what is hidden by default, with its content', () => {
		const tree = sampleTree()
		tree.layers[3] = { ...tree.layers[3], defaultVisible: false }
		tree.sources[1] = { ...tree.sources[1], defaultVisible: false }
		expect(publicLegendRows(tree).map((row) => row.id)).toEqual(['A', 'A1', 'A2'])
	})

	it('marks an Image calée and keeps a Source legend address', () => {
		const tree = sampleTree()
		tree.sources[0] = { ...tree.sources[0], kind: 'image' }
		tree.sources[1] = { ...tree.sources[1], legendUrl: 'https://legend.test/l.png' }
		const rows = publicLegendRows(tree)
		expect(rows.find((row) => row.id === 's1')?.kind).toBe('image')
		expect(rows.find((row) => row.id === 's0')).toMatchObject({
			kind: 'tiles',
			legendUrl: 'https://legend.test/l.png',
		})
	})
})
