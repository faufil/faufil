import type { LayerRow } from './tree'

// The name a tree row shows: its Calque's, Objet's or Source's.
export function rowName(row: LayerRow): string {
	if (row.kind === 'layer') return row.layer.name
	if (row.kind === 'feature') return row.feature.name
	return row.source.name
}
