import { resolveLayerStyle, resolveObjectStyle } from '@faufil/domain'
import { Grid2x2, Image as ImageIcon, Link2, Pentagon, Spline } from 'lucide-react'
import type { ComponentType } from 'react'

import type { LayerRow } from '@/lib/layer-tree/tree'
import type { WireLayerTree as LayerTree } from '@/lib/layer-tree/types'
import { cn } from '@/lib/utils'

import { PointRowIcon } from './layer-row-point-icon'
import type { WireLayerLink } from './linked/use-layer-links'

// The leading mark of a tree row: the Calque's swatch, the Objet's geometry, the
// Source's kind, or the link of a Calque lié. Split out of layer-row.tsx.

function Swatch({ color, className }: { color: string; className?: string }) {
	return (
		<span
			aria-hidden="true"
			className={cn('size-3 shrink-0 rounded-[3px]', className)}
			style={{ backgroundColor: color }}
		/>
	)
}

function KindIcon({ row, color, tree }: { row: LayerRow; color: string; tree: LayerTree }) {
	const icon = (Icon: ComponentType<{ className?: string; style?: React.CSSProperties }>) => (
		<Icon className="size-4 shrink-0" style={{ color }} />
	)
	if (row.kind === 'layer') return <Swatch color={color} className="size-3.5" />
	if (row.kind === 'source') {
		const Icon = row.source.kind === 'image' ? ImageIcon : Grid2x2
		return <Icon className="size-4 shrink-0 text-muted-foreground" />
	}
	switch (row.feature.geometry.type) {
		case 'Polygon':
			return icon(Pentagon)
		case 'LineString':
			return icon(Spline)
		default:
			return (
				<PointRowIcon row={row} tree={tree} color={color} fallback={<Swatch color={color} />} />
			)
	}
}

export function rowColor(row: LayerRow, tree: LayerTree): string {
	if (row.kind === 'layer') return resolveLayerStyle(tree.layers, row.layer.id).color
	if (row.kind === 'feature') {
		// The shape takes the color its class gives it.
		return resolveObjectStyle(tree.layers, row.feature).color
	}
	return '#6b7280'
}

export function RowIcon({
	row,
	link,
	color,
	tree,
}: {
	row: LayerRow
	link?: WireLayerLink
	color: string
	tree: LayerTree
}) {
	if (link) return <Link2 className="size-4 shrink-0" style={{ color }} />
	return <KindIcon row={row} color={color} tree={tree} />
}
