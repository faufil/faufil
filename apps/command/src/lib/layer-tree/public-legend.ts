import { resolveLayerStyle } from '@faufil/domain'

import { buildLayerRows } from './tree'
import type { WireLayerTree } from './types'
import { isShownOnMap } from './visibility'

// The public link's legend: the Calques and Sources shown by
// default, in tree order, each Calque with its inherited color. Objets are not
// listed (their Calque stands for them). The server already leaves out what is
// hidden by default; the check here keeps the legend honest on its own.
export type PublicLegendRow =
	| { kind: 'layer'; id: string; depth: number; name: string; color: string }
	| {
			kind: 'tiles' | 'image'
			id: string
			depth: number
			name: string
			legendUrl: string | null
	  }

const NO_LOCAL_CHOICES = {}

export function publicLegendRows(tree: WireLayerTree): PublicLegendRow[] {
	const expandedIds = new Set(tree.layers.map((layer) => layer.id))
	return buildLayerRows(tree, { expandedIds }).flatMap((row): PublicLegendRow[] => {
		if (row.kind === 'feature' || !isShownOnMap(tree, NO_LOCAL_CHOICES, row.id)) return []
		if (row.kind === 'layer') {
			return [
				{
					kind: 'layer',
					id: row.id,
					depth: row.depth,
					name: row.layer.name,
					color: resolveLayerStyle(tree.layers, row.id).color,
				},
			]
		}
		return [
			{
				kind: row.source.kind === 'image' ? 'image' : 'tiles',
				id: row.id,
				depth: row.depth,
				name: row.source.name,
				legendUrl: row.source.legendUrl,
			},
		]
	})
}
