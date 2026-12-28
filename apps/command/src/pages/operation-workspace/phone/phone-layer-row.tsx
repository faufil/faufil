import {
	ArrowDown,
	ArrowUp,
	ChevronDown,
	ChevronRight,
	Eye,
	EyeOff,
	MoreHorizontal,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { rowName } from '@/lib/layer-tree/row-name'
import type { LayerRow } from '@/lib/layer-tree/tree'
import { cn } from '@/lib/utils'

import { LayerCheckBox } from '../layers-panel/layer-check-box'
import { LayerRowLegend } from '../layers-panel/layer-legend'
import { type LayerRowViewProps, OpacityRow, type RowAction } from '../layers-panel/layer-row'
import { RowIcon, rowColor } from '../layers-panel/layer-row-icon'
import { RowMenuItems } from '../layers-panel/layer-row-menu-items'
import { LinkedState } from '../layers-panel/linked/linked-state'
import { useOperationWorkspace } from '../workspace-context'
import { layerSummary } from './phone-layer-summary'
import { PHONE_MENU_CLASS } from './phone-menu-class'

const TOUCH = 'flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground'

// A row of the Calques tree on a phone (maquette 12): its box, its color,
// its name over what it holds, and a « ⋯ » menu with the desktop's entries. Monter, Descendre and
// « Déplacer vers… » stand in for the drag and drop; the default eye moves into the menu.
export function PhoneLayerRow(props: LayerRowViewProps) {
	const { t } = useTranslation()
	const { row, tree, link, checkState, selected, canEdit, onSelect, onToggleExpand } = props
	const name = rowName(row) || t('workspace.layersPanel.row.kindPoint')
	const color = rowColor(row, tree)
	const indent = 8 + row.depth * 20
	const expandable = row.kind === 'layer' && row.expandable
	return (
		<div
			role="treeitem"
			aria-label={name}
			aria-level={row.depth + 1}
			aria-selected={selected}
			aria-expanded={expandable ? row.expanded : undefined}
			data-testid={`layer-row-${row.id}`}
			className="border-b"
		>
			<div
				className={cn('flex min-h-16 items-center gap-1 pr-2', selected && 'bg-primary/10')}
				style={{ paddingLeft: indent }}
			>
				{/* The whole 44 px square toggles the box. */}
				{/* biome-ignore lint/a11y/noLabelWithoutControl: the input is LayerCheckBox's */}
				<label className={cn(TOUCH, '[&>input]:size-6')}>
					<LayerCheckBox
						state={checkState}
						label={t(
							checkState === 'unchecked'
								? 'workspace.layersPanel.row.showHere'
								: 'workspace.layersPanel.row.hideHere',
							{ name },
						)}
						onChange={() => props.onToggleBox(row)}
					/>
				</label>
				<button
					type="button"
					className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
					onClick={() => onSelect(row)}
				>
					{row.kind === 'layer' ? (
						<span
							aria-hidden="true"
							className="size-5 shrink-0 rounded-[4px]"
							style={{ backgroundColor: color }}
						/>
					) : (
						<RowIcon row={row} link={link} color={color} tree={tree} />
					)}
					<span className="flex min-w-0 flex-col">
						<span className={cn('truncate text-base', row.kind === 'layer' && 'font-semibold')}>
							{name}
						</span>
						{row.kind === 'layer' &&
							(link ? <LinkedState link={link} /> : <Summary row={row} tree={tree} />)}
					</span>
				</button>
				{expandable && (
					<button
						type="button"
						aria-label={t(
							row.expanded
								? 'workspace.layersPanel.row.collapse'
								: 'workspace.layersPanel.row.expand',
							{ name },
						)}
						className={TOUCH}
						onClick={() => onToggleExpand(row.id)}
					>
						{row.expanded ? (
							<ChevronDown className="size-5" />
						) : (
							<ChevronRight className="size-5" />
						)}
					</button>
				)}
				{canEdit && <PhoneRowMenu {...props} name={name} />}
			</div>
			<LayerRowLegend row={row} tree={tree} indent={indent + 52} />
			{selected && row.kind === 'source' && (
				<OpacityRow
					row={row}
					name={name}
					opacity={props.opacity}
					onChange={(value) => props.onOpacityChange(row, value)}
				/>
			)}
		</div>
	)
}

function Summary({ row, tree }: { row: LayerRow; tree: LayerRowViewProps['tree'] }) {
	const { t } = useTranslation()
	const { key, count } = layerSummary(tree, row.id)
	return (
		<span className="truncate text-sm text-muted-foreground">
			{t(`workspace.phone.layers.summary.${key}`, { count })}
		</span>
	)
}

function PhoneRowMenu(props: LayerRowViewProps & { name: string }) {
	const { t } = useTranslation()
	const { phoneSheet } = useOperationWorkspace()
	const { row, name, link, defaultVisible } = props
	// Settings take the panel at full height; a drawing needs the map.
	function onAction(target: LayerRow, action: RowAction) {
		if (action === 'settings') phoneSheet.setSheetHeight('high')
		if (action.startsWith('draw')) phoneSheet.setSheetHeight('low')
		props.onAction(target, action)
	}
	const defaultKey = defaultVisible ? 'hideByDefault' : 'showByDefault'
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					aria-label={t('workspace.layersPanel.row.menu', { name })}
					className={TOUCH}
				>
					<MoreHorizontal className="size-5" />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className={PHONE_MENU_CLASS}>
				<DropdownMenuItem onSelect={() => props.onKeyboardMove(row, 'up')}>
					<ArrowUp className="size-4" />
					{t('workspace.phone.layers.moveUp')}
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => props.onKeyboardMove(row, 'down')}>
					<ArrowDown className="size-4" />
					{t('workspace.phone.layers.moveDown')}
				</DropdownMenuItem>
				{/* An Objet follows its Calque: it has no shared default to set. */}
				{row.kind !== 'feature' && (
					<DropdownMenuItem onSelect={() => props.onToggleDefault(row)}>
						{defaultVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
						{t(`workspace.layersPanel.row.${defaultKey}Tip`)}
					</DropdownMenuItem>
				)}
				<DropdownMenuSeparator />
				<RowMenuItems
					row={row}
					linked={!!link}
					canEditSource={
						!!props.canEditSources && row.kind === 'source' && row.source.kind === 'tiles'
					}
					onAction={onAction}
				/>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
