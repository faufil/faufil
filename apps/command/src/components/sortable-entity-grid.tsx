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
	rectSortingStrategy,
	sortableKeyboardCoordinates,
	useSortable,
} from '@dnd-kit/sortable'
import { GripVertical } from 'lucide-react'
import { type ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

// Catalog ordering shared by every Type catalog (nothing here knows a POI Type).
// The whole ordered list goes back on drop, never "moved X to Y": the
// write is idempotent and a lost concurrent write reads as last-writer-wins.

interface SortableEntityGridProps<T> {
	items: Array<T> | undefined
	emptyText: string
	sortable: boolean // false: no handles, no drag, for a viewer who may not reorder
	onReorder: (orderedIds: string[]) => void
	renderItem: (item: T) => ReactNode
	// `list`: one bordered row per item, handle on the left, rows separated.
	layout?: 'grid' | 'list'
	header?: ReactNode // A column-header row, first inside the `list` box (org-03).
}

export function SortableEntityGrid<T extends { id: string }>({
	items,
	emptyText,
	sortable,
	onReorder,
	renderItem,
	layout = 'grid',
	header,
}: SortableEntityGridProps<T>) {
	const sensors = useSensors(
		useSensor(PointerSensor, {
			// Without a threshold, a click on the card's own buttons starts a drag.
			activationConstraint: { distance: 4 },
		}),
		// Keyboard reordering is required: space picks up, arrows move, space drops.
		useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
	)

	const ids = useMemo(() => (items ?? []).map((item) => item.id), [items])

	if (!items || items.length === 0) return <p className="text-muted-foreground">{emptyText}</p>

	function handleDragEnd(event: DragEndEvent) {
		const { active, over } = event
		if (!over || active.id === over.id) return
		const from = ids.indexOf(String(active.id))
		const to = ids.indexOf(String(over.id))
		if (from === -1 || to === -1) return
		// The complete list, in its new order — the server renumbers 0..n-1 and rejects
		// anything that isn't exactly this scope's own set.
		onReorder(arrayMove(ids, from, to))
	}

	return (
		<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
			<SortableContext items={ids} strategy={rectSortingStrategy}>
				<div
					className={layout === 'list' ? LIST_CLASS : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'}
				>
					{layout === 'list' && header}
					{items.map((item) => (
						<SortableCell key={item.id} id={item.id} sortable={sortable} layout={layout}>
							{renderItem(item)}
						</SortableCell>
					))}
				</div>
			</SortableContext>
		</DndContext>
	)
}

const LIST_CLASS = 'flex flex-col divide-y overflow-hidden rounded-lg border bg-card'

function SortableCell({
	id,
	sortable,
	layout,
	children,
}: { id: string; sortable: boolean; layout: 'grid' | 'list'; children: ReactNode }) {
	const { t } = useTranslation()
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
		id,
		disabled: !sortable,
	})

	return (
		<div
			ref={setNodeRef}
			// Hand-rolled: `@dnd-kit/utilities` is only a transitive dependency.
			style={{
				transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
				transition,
			}}
			className={cn('relative', isDragging && 'z-10 opacity-80')}
		>
			{sortable && (
				<button
					type="button"
					{...attributes}
					{...listeners}
					aria-label={t('catalogOrdering.dragHandle')}
					className={cn(
						'absolute left-2 z-10 flex cursor-grab items-center rounded p-1 text-muted-foreground hover:bg-accent active:cursor-grabbing',
						layout === 'list' ? 'top-1/2 -translate-y-1/2' : 'top-2',
					)}
				>
					<GripVertical className="size-4" />
				</button>
			)}
			<div className={cn(sortable && (layout === 'list' ? 'pl-8' : 'pl-6'))}>{children}</div>
		</div>
	)
}
