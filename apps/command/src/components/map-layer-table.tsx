// The bespoke sortable table both Calque tiers render their
// catalog with (poignée/Calque/Source/Opacité/actions, design 2a). Factored
// out of the Organization tier's layers-panel.tsx so the Operation tier's tab
// in parametres-calques-section.tsx reuses the exact same table instead of a
// second, near-identical DnD table — the two catalogs differ only in which
// scope id backs their `list`/`reorder` mutations, which the caller owns.
import {
	DndContext,
	type DragEndEvent,
	KeyboardSensor,
	PointerSensor,
	closestCenter,
	useSensor,
	useSensors,
} from '@dnd-kit/core'
import {
	SortableContext,
	arrayMove,
	sortableKeyboardCoordinates,
	useSortable,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { GripVertical, Pencil, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { formatLayerKind } from '@/lib/map-layer-kind'
import { cn } from '@/lib/utils'

export interface MapLayerTableRow {
	id: string
	name: string
	sourceLabel: string
	urlTemplate: string
	attribution: string
	defaultOpacity: number
}

export function MapLayerTable<TRow extends MapLayerTableRow>({
	layers,
	canManage,
	onReorder,
	onEdit,
	onDelete,
	emptyTitle,
	emptyBody,
}: {
	layers: TRow[] | undefined
	canManage: boolean
	onReorder: (orderedIds: string[]) => void
	onEdit: (layer: TRow) => void
	onDelete: (layer: TRow) => void
	emptyTitle: string
	emptyBody: string
}) {
	const { t } = useTranslation()

	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
		useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
	)
	const ids = useMemo(() => (layers ?? []).map((layer) => layer.id), [layers])

	function handleDragEnd(event: DragEndEvent) {
		const { active, over } = event
		if (!over || active.id === over.id) return
		const from = ids.indexOf(String(active.id))
		const to = ids.indexOf(String(over.id))
		if (from === -1 || to === -1) return
		onReorder(arrayMove(ids, from, to))
	}

	if (!layers || layers.length === 0) {
		return (
			<div className="flex flex-col gap-1 rounded-xl border p-6">
				<p className="font-medium">{emptyTitle}</p>
				<p className="text-sm text-muted-foreground">{emptyBody}</p>
			</div>
		)
	}

	return (
		<div className="overflow-hidden rounded-xl border">
			{/* DndContext renders its own hidden a11y-announcer <div>s as a
			sibling of its children — placed *inside* <table> (between <thead>
			and <tbody>, as an earlier version of this had it) that's an invalid
			<div> child of <table>, which the browser then reparents outside the
			table entirely and breaks the DOM the rest of this page assumes.
			DndContext must wrap the whole <table>; SortableContext (a pure
			context provider, no DOM of its own) is the one that wraps <tbody>. */}
			<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
				<table className="w-full text-sm">
					<thead className="border-b bg-muted/40 text-xs text-muted-foreground uppercase">
						<tr>
							{canManage && (
								<th scope="col" className="w-8">
									<span className="sr-only">{t('catalogOrdering.column')}</span>
								</th>
							)}
							<th className="px-4 py-2 text-left">{t('mapLayers.columnLayer')}</th>
							<th className="px-4 py-2 text-left">{t('mapLayers.columnSource')}</th>
							<th className="px-4 py-2 text-left">{t('mapLayers.columnOpacity')}</th>
							{canManage && (
								<th scope="col" className="w-20">
									<span className="sr-only">{t('common.actionsColumn')}</span>
								</th>
							)}
						</tr>
					</thead>
					<SortableContext items={ids} strategy={verticalListSortingStrategy}>
						<tbody>
							{layers.map((layer) => (
								<LayerRow
									key={layer.id}
									layer={layer}
									canManage={canManage}
									kindLabel={formatLayerKind(layer.urlTemplate)}
									onEdit={() => onEdit(layer)}
									onDelete={() => onDelete(layer)}
								/>
							))}
						</tbody>
					</SortableContext>
				</table>
			</DndContext>
		</div>
	)
}

function LayerRow<TRow extends MapLayerTableRow>({
	layer,
	canManage,
	kindLabel,
	onEdit,
	onDelete,
}: {
	layer: TRow
	canManage: boolean
	kindLabel: string
	onEdit: () => void
	onDelete: () => void
}) {
	const { t } = useTranslation()
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
		id: layer.id,
		disabled: !canManage,
	})

	return (
		<tr
			ref={setNodeRef}
			style={{
				transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
				transition,
			}}
			className={cn('border-b last:border-b-0', isDragging && 'relative z-10 bg-accent/40')}
		>
			{canManage && (
				<td className="px-2">
					<button
						type="button"
						{...attributes}
						{...listeners}
						aria-label={t('catalogOrdering.dragHandle')}
						className="flex cursor-grab items-center rounded p-1 text-muted-foreground hover:bg-accent active:cursor-grabbing"
					>
						<GripVertical className="size-4" />
					</button>
				</td>
			)}
			<td className="px-4 py-3">
				<div className="font-medium">{layer.name}</div>
				<div className="text-xs text-muted-foreground">
					{layer.sourceLabel} · {kindLabel}
				</div>
			</td>
			<td className="max-w-xs px-4 py-3">
				<div className="truncate font-mono text-xs">{layer.urlTemplate}</div>
				<div className="truncate text-xs text-muted-foreground">{layer.attribution}</div>
			</td>
			<td className="px-4 py-3 tabular-nums">{layer.defaultOpacity}%</td>
			{canManage && (
				<td className="px-4 py-3">
					<div className="flex items-center justify-end gap-1">
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label={t('common.editNamed', { name: layer.name })}
							onClick={onEdit}
						>
							<Pencil />
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label={t('common.deleteNamed', { name: layer.name })}
							onClick={onDelete}
						>
							<Trash2 />
						</Button>
					</div>
				</td>
			)}
		</tr>
	)
}
