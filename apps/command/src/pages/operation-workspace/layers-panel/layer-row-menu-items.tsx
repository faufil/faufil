import { ChevronRight, Download, MapPin, Move, Pencil, Plus, Settings2, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import type { LayerRow } from '@/lib/layer-tree/tree'

import { DrawSubMenu } from './layer-row-draw-menu'
import { type RowAction, convertTargetOf } from './layer-row-menu'

// The entries of a tree row's « ⋯ » menu, shared by the desktop row and the phone row.
export function RowMenuItems({
	row,
	linked,
	canEditSource = false,
	onAction,
}: {
	row: LayerRow
	// A Calque lié is read-only, its Objets live in its tile file: no drawing, no export.
	linked: boolean
	// A tile Source, for an Admin: edit its address, or delete it.
	canEditSource?: boolean
	onAction: (row: LayerRow, action: RowAction) => void
}) {
	const { t } = useTranslation()
	const isLayer = row.kind === 'layer'
	const convertTarget = convertTargetOf(row)
	return (
		<>
			{row.kind !== 'source' && (
				<DropdownMenuItem onSelect={() => onAction(row, 'rename')}>
					<Pencil className="size-4" />
					{t('workspace.layersPanel.menu.rename')}
				</DropdownMenuItem>
			)}
			{canEditSource && (
				<DropdownMenuItem onSelect={() => onAction(row, 'editSource')}>
					<Pencil className="size-4" />
					{t('workspace.layersPanel.menu.editSource')}
				</DropdownMenuItem>
			)}
			{isLayer && (
				<DropdownMenuItem onSelect={() => onAction(row, 'settings')}>
					<Settings2 className="size-4" />
					{t('workspace.layersPanel.menu.settings')}
				</DropdownMenuItem>
			)}
			{isLayer && !linked && <DrawSubMenu onDraw={(action) => onAction(row, action)} />}
			{row.kind === 'source' && row.source.kind === 'image' && (
				<DropdownMenuItem onSelect={() => onAction(row, 'placeImage')}>
					<Move className="size-4" />
					{t('workspace.layersPanel.menu.placeImage')}
				</DropdownMenuItem>
			)}
			{convertTarget && (
				<DropdownMenuItem onSelect={() => onAction(row, 'convert')}>
					<MapPin className="size-4" />
					{t(`workspace.layersPanel.menu.convert${convertTarget === 'poi' ? 'Poi' : 'Zone'}`)}
				</DropdownMenuItem>
			)}
			<DropdownMenuItem onSelect={() => onAction(row, 'moveTo')}>
				<ChevronRight className="size-4" />
				{t('workspace.layersPanel.menu.moveTo')}
			</DropdownMenuItem>
			{isLayer && !linked && (
				<DropdownMenuItem onSelect={() => onAction(row, 'export')}>
					<Download className="size-4" />
					{t('workspace.layersPanel.menu.exportGeoJson')}
				</DropdownMenuItem>
			)}
			{isLayer && (
				<DropdownMenuItem onSelect={() => onAction(row, 'newSublayer')}>
					<Plus className="size-4" />
					{t('workspace.layersPanel.menu.newSublayer')}
				</DropdownMenuItem>
			)}
			{(row.kind !== 'source' || canEditSource) && (
				<>
					<DropdownMenuSeparator />
					<DropdownMenuItem variant="destructive" onSelect={() => onAction(row, 'delete')}>
						<Trash2 className="size-4" />
						{t('workspace.layersPanel.menu.delete')}
					</DropdownMenuItem>
				</>
			)}
		</>
	)
}
