import { MoreHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { LayerRow } from '@/lib/layer-tree/tree'

import type { LayerDrawTool } from '../use-layer-workspace'
import { RowMenuItems } from './layer-row-menu-items'

export type RowAction =
	| 'rename'
	| 'editSource'
	| 'settings'
	| 'moveTo'
	| 'newSublayer'
	| 'export'
	| 'delete'
	| 'convert'
	| 'drawPoint'
	| 'drawLine'
	| 'drawPolygon'
	| 'placeImage'

export const DRAW_ACTION_TOOL: Record<
	Extract<RowAction, 'drawPoint' | 'drawLine' | 'drawPolygon'>,
	LayerDrawTool
> = { drawPoint: 'Point', drawLine: 'LineString', drawPolygon: 'Polygon' }

// A point becomes a POI, a polygon a Zone; a line converts to nothing.
export function convertTargetOf(row: LayerRow): 'poi' | 'zone' | null {
	if (row.kind !== 'feature') return null
	if (row.feature.geometry.type === 'Point') return 'poi'
	return row.feature.geometry.type === 'Polygon' ? 'zone' : null
}

export function RowMenu({
	row,
	name,
	linked,
	canEditSource = false,
	onAction,
}: {
	row: LayerRow
	name: string
	linked: boolean
	canEditSource?: boolean
	onAction: (row: LayerRow, action: RowAction) => void
}) {
	const { t } = useTranslation()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					aria-label={t('workspace.layersPanel.row.menu', { name })}
					className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
				>
					<MoreHorizontal className="size-4" />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<RowMenuItems {...{ row, linked, canEditSource, onAction }} />
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
