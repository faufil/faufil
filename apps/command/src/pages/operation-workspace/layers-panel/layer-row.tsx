import { useDraggable, useDroppable } from '@dnd-kit/core'
import { ChevronDown, ChevronRight, Eye, EyeOff, GripVertical } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Slider } from '@/components/ui/slider'
import { rowName } from '@/lib/layer-tree/row-name'
import type { LayerRow } from '@/lib/layer-tree/tree'
import type { WireLayerTree as LayerTree } from '@/lib/layer-tree/types'
import type { CheckState } from '@/lib/layer-tree/visibility'
import { cn } from '@/lib/utils'

import { LayerCheckBox } from './layer-check-box'
import { LayerRowLegend } from './layer-legend'
import { RowIcon, rowColor } from './layer-row-icon'
import { type RowAction, RowMenu } from './layer-row-menu'
import { LinkedState } from './linked/linked-state'
import type { WireLayerLink } from './linked/use-layer-links'
import { SourceLegend } from './source-legend'

export type { RowAction }

export interface DropHint {
	overId: string
	placement: 'before' | 'after' | 'into'
}

export interface LayerRowViewProps {
	row: LayerRow
	tree: LayerTree
	canEdit: boolean
	// A tile Source's address is Admin-only.
	canEditSources?: boolean
	// The box: shown on my map. The eye: shown by default for users (Admin, Éditeur).
	checkState: CheckState
	defaultVisible: boolean
	// Percent, only read for a Source.
	opacity: number
	selected: boolean
	link?: WireLayerLink
	dropHint: DropHint | null
	onToggleExpand: (layerId: string) => void
	onToggleBox: (row: LayerRow) => void
	onToggleDefault: (row: LayerRow) => void
	onOpacityChange: (row: LayerRow, opacity: number) => void
	onSelect: (row: LayerRow) => void
	onAction: (row: LayerRow, action: RowAction) => void
	onKeyboardMove: (row: LayerRow, direction: 'up' | 'down') => void
}

function DropLine({ hint }: { hint: DropHint['placement'] | null }) {
	if (hint !== 'before' && hint !== 'after') return null
	const side = hint === 'before' ? '-top-px' : '-bottom-px'
	return <span className={cn('pointer-events-none absolute inset-x-0 h-0.5 bg-primary', side)} />
}

function RowDetail({ row, link }: { row: LayerRow; link: WireLayerLink | undefined }) {
	if (row.kind !== 'layer') return null
	if (link) return <LinkedState link={link} />
	return <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{row.count}</span>
}

function ExpandToggle({
	row,
	name,
	onToggle,
}: {
	row: LayerRow
	name: string
	onToggle: (id: string) => void
}) {
	const { t } = useTranslation()
	if (row.kind !== 'layer' || !row.expandable) return <span className="size-5 shrink-0" />
	return (
		<button
			type="button"
			aria-label={t(
				row.expanded ? 'workspace.layersPanel.row.collapse' : 'workspace.layersPanel.row.expand',
				{ name },
			)}
			className="flex size-5 shrink-0 items-center justify-center text-muted-foreground"
			onClick={() => onToggle(row.id)}
		>
			{row.expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
		</button>
	)
}

export function LayerRowView({
	row,
	tree,
	canEdit,
	canEditSources = false,
	checkState,
	defaultVisible,
	opacity,
	selected,
	link,
	dropHint,
	onToggleExpand,
	onToggleBox,
	onToggleDefault,
	onOpacityChange,
	onSelect,
	onAction,
	onKeyboardMove,
}: LayerRowViewProps) {
	const { t } = useTranslation()
	const name = rowName(row) || t('workspace.layersPanel.row.kindPoint')
	const { setNodeRef: setDropRef } = useDroppable({ id: row.id, data: { row } })
	const {
		setNodeRef: setDragRef,
		attributes,
		listeners,
		isDragging,
	} = useDraggable({ id: row.id, data: { row }, disabled: !canEdit })

	const color = rowColor(row, tree)
	const hint = dropHint?.overId === row.id ? dropHint.placement : null

	function handleKeyDown(event: KeyboardEvent) {
		// The opacity slider sits inside the treeitem: its arrows are its own.
		if (!canEdit || !event.shiftKey || (event.target as HTMLElement).closest('[role="slider"]'))
			return
		if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
			event.preventDefault()
			onKeyboardMove(row, event.key === 'ArrowUp' ? 'up' : 'down')
		}
	}

	// A tree holds only treeitems: the legend and the opacity sit inside this one.
	return (
		<div
			role="treeitem"
			aria-label={name}
			aria-level={row.depth + 1}
			aria-selected={selected}
			aria-expanded={row.kind === 'layer' && row.expandable ? row.expanded : undefined}
			// biome-ignore lint/a11y/noNoninteractiveTabindex: a treeitem takes focus so Maj + arrows can move it
			tabIndex={0}
			data-testid={`layer-row-${row.id}`}
			onKeyDown={handleKeyDown}
			className="group outline-none"
		>
			<div
				ref={setDropRef}
				className={cn(
					'relative flex h-9 items-center gap-1 rounded-md pr-1 text-sm group-focus-visible:ring-2 group-focus-visible:ring-ring',
					selected && 'bg-primary/10 ring-1 ring-primary/50',
					hint === 'into' && 'bg-primary/15 ring-2 ring-primary',
					isDragging && 'opacity-40',
				)}
				style={{ paddingLeft: row.depth * 16 + 2 }}
			>
				<DropLine hint={hint} />

				{canEdit ? (
					<button
						type="button"
						ref={setDragRef}
						aria-label={t('workspace.layersPanel.row.dragHandle', { name })}
						className="flex size-5 shrink-0 cursor-grab items-center justify-center text-muted-foreground/60 hover:text-foreground"
						{...attributes}
						{...listeners}
					>
						<GripVertical className="size-3.5" />
					</button>
				) : (
					<span className="size-5 shrink-0" />
				)}

				<ExpandToggle row={row} name={name} onToggle={onToggleExpand} />

				<LayerCheckBox
					state={checkState}
					label={t(
						checkState === 'unchecked'
							? 'workspace.layersPanel.row.showHere'
							: 'workspace.layersPanel.row.hideHere',
						{ name },
					)}
					onChange={() => onToggleBox(row)}
				/>

				<button
					type="button"
					className="flex min-w-0 flex-1 items-center gap-2 text-left"
					onClick={() => onSelect(row)}
				>
					<RowIcon row={row} link={link} color={color} tree={tree} />
					<span className={cn('truncate', row.kind === 'layer' && 'font-medium')}>{name}</span>
				</button>

				<RowDetail row={row} link={link} />

				{/* An Objet follows its Calque: it has no shared default to set. */}
				{canEdit && row.kind !== 'feature' && (
					<DefaultEye
						name={name}
						defaultVisible={defaultVisible}
						onToggle={() => onToggleDefault(row)}
					/>
				)}

				{canEdit && (
					<RowMenu
						row={row}
						name={name}
						linked={!!link}
						canEditSource={canEditSources && row.kind === 'source' && row.source.kind === 'tiles'}
						onAction={onAction}
					/>
				)}
			</div>
			<LayerRowLegend row={row} tree={tree} indent={row.depth * 16 + 52} />
			{selected && row.kind === 'source' && (
				<>
					<OpacityRow
						row={row}
						name={name}
						opacity={opacity}
						onChange={(value) => onOpacityChange(row, value)}
					/>
					<SourceLegend name={name} legendUrl={row.source.legendUrl} indent={row.depth * 16 + 52} />
				</>
			)}
		</div>
	)
}

function DefaultEye({
	name,
	defaultVisible,
	onToggle,
}: {
	name: string
	defaultVisible: boolean
	onToggle: () => void
}) {
	const { t } = useTranslation()
	const key = defaultVisible ? 'hideByDefault' : 'showByDefault'
	return (
		<button
			type="button"
			aria-label={t(`workspace.layersPanel.row.${key}`, { name })}
			title={t(`workspace.layersPanel.row.${key}Tip`)}
			aria-pressed={defaultVisible}
			className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
			onClick={onToggle}
		>
			{defaultVisible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
		</button>
	)
}

export function OpacityRow({
	row,
	name,
	opacity,
	onChange,
}: {
	row: LayerRow
	name: string
	opacity: number
	onChange: (opacity: number) => void
}) {
	const { t } = useTranslation()
	return (
		<div className="flex h-8 items-center gap-2 pr-3" style={{ paddingLeft: row.depth * 16 + 52 }}>
			<Slider
				min={10}
				max={100}
				step={10}
				aria-label={t('workspace.layersPanel.row.opacityOf', { name })}
				value={[opacity]}
				onValueChange={([value]) => onChange(value)}
			/>
			<span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
				{t('workspace.layersPanel.row.opacity', { value: opacity })}
			</span>
		</div>
	)
}
