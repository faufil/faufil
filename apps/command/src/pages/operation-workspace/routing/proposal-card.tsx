import { DndContext, type DragEndEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import {
	SortableContext,
	arrayMove,
	useSortable,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { estimatedDuration } from '@faufil/domain'
import { formatDuration } from '@faufil/i18n'
import { GripVertical, Lock, Pin } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import type { ProposalCard as Card, ProposalPoint } from './distribution-selection'
import type { OrderTimes } from './manual-order'

// One Moyen of the proposal in step 2. Its planned POIs carry a
// handle: dragged with the pointer, or with the keyboard (Space picks up, arrows move, Space
// drops, Escape puts back). The POI « En route » stays first, without a handle.

// The dialog leaves Escape to a handle that holds a POI (`DistributionDialog`).
export const REORDERING_ATTRIBUTE = 'data-reordering'

// dnd-kit speaks English to screen readers by default; this card announces in its own words.
const SILENT = {
	onDragStart: () => undefined,
	onDragOver: () => undefined,
	onDragEnd: () => undefined,
	onDragCancel: () => undefined,
}

const STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 }

// What a key does to a handle: `order` is the order shown while its POI is held, else null.
function keyAction(
	eventKey: string,
	key: string,
	order: string[] | null,
	keys: string[],
): { type: 'hold' | 'drop'; order: string[] } | { type: 'cancel' } | null {
	if (eventKey === ' ' || eventKey === 'Enter') {
		return order ? { type: 'drop', order } : { type: 'hold', order: keys }
	}
	if (!order) return null
	if (eventKey === 'Escape') return { type: 'cancel' }
	const step = STEPS[eventKey]
	if (step === undefined) return null
	const from = order.indexOf(key)
	const to = Math.min(Math.max(from + step, 0), order.length - 1)
	return { type: 'hold', order: arrayMove(order, from, to) }
}

interface ProposalCardProps {
	card: Card
	color: string | undefined
	// Where the times of an order changed by hand stand; null while the proposed order stands.
	orderStatus: OrderTimes['status'] | null
	onReorder: (poiIds: string[]) => void
	onRestore: () => void
}

export function ProposalCard({
	card,
	color,
	orderStatus,
	onReorder,
	onRestore,
}: ProposalCardProps) {
	const { t, i18n } = useTranslation()
	const sensors = useSensors(
		// Without a threshold, a click on the handle starts a drag.
		useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
	)
	const head = card.points.filter((point) => point.enRoute)
	const stops = card.points.filter((point) => !point.enRoute)
	const keys = stops.map((point) => point.key)
	// Keyboard: the POI held and the order shown while it moves, not yet sent.
	const [held, setHeld] = useState<{ key: string; order: string[] } | null>(null)
	const [announcement, setAnnouncement] = useState('')
	const handles = useRef(new Map<string, HTMLButtonElement>())
	// True from a keyboard move until its handle has the focus back.
	const moving = useRef(false)
	const shown = held ? held.order.flatMap((key) => stops.filter((p) => p.key === key)) : stops
	const sortable = stops.length > 1

	// Moving a row can take the focus away from its handle: give it back.
	useLayoutEffect(() => {
		if (held) handles.current.get(held.key)?.focus()
		moving.current = false
	}, [held])

	const announce = (key: string, order: string[]) => {
		const name = stops.find((point) => point.key === key)?.name ?? ''
		const rank = head.length + order.indexOf(key) + 1
		setAnnouncement(t('workspace.routing.distribution.reorderPosition', { name, rank }))
	}
	const drop = (order: string[]) => {
		setHeld(null)
		if (order.some((key, index) => key !== keys[index])) onReorder(order)
	}
	const onHandleKey = (key: string) => (event: KeyboardEvent) => {
		const action = keyAction(event.key, key, held?.key === key ? held.order : null, keys)
		if (!action) return
		event.preventDefault()
		if (action.type === 'cancel') {
			setHeld(null)
			setAnnouncement(t('workspace.routing.distribution.reorderCancelled'))
		} else if (action.type === 'drop') drop(action.order)
		else {
			moving.current = true
			setHeld({ key, order: action.order })
			announce(key, action.order)
		}
	}
	const onDragEnd = ({ active, over }: DragEndEvent) => {
		if (!over || active.id === over.id) return
		drop(arrayMove(keys, keys.indexOf(String(active.id)), keys.indexOf(String(over.id))))
	}
	const formatTime = (time: number) =>
		new Date(time).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })

	return (
		<div className="rounded-lg border px-2.5 py-2" data-testid="proposal">
			<div className="flex items-center gap-2">
				<span
					aria-hidden="true"
					className="size-3 shrink-0 rounded-sm"
					style={{ background: color }}
				/>
				<h4 className="min-w-0 flex-1 truncate font-medium">{card.assetName}</h4>
				<span className="text-xs text-muted-foreground">
					{t('workspace.routing.distribution.poiCount', { count: card.points.length })}
					{card.durationSeconds !== null
						? ` · ${formatDuration(t, estimatedDuration(card.durationSeconds))}`
						: orderStatus !== null && ' · —'}
				</span>
			</div>
			<ol>
				{head.map((point) => (
					<PointRow
						key={point.key}
						point={point}
						rank={1}
						color={color}
						formatTime={formatTime}
						indent={sortable}
					/>
				))}
				<DndContext
					sensors={sensors}
					onDragEnd={onDragEnd}
					accessibility={{ announcements: SILENT }}
				>
					<SortableContext items={keys} strategy={verticalListSortingStrategy}>
						{shown.map((point, index) => (
							<SortableRow
								key={point.key}
								id={point.key}
								disabled={!sortable}
								handle={(listeners) => (
									<button
										type="button"
										ref={(node) => {
											if (node) handles.current.set(point.key, node)
											else handles.current.delete(point.key)
										}}
										{...listeners}
										{...{ [REORDERING_ATTRIBUTE]: held?.key === point.key ? 'true' : undefined }}
										aria-pressed={held?.key === point.key}
										aria-label={t('workspace.routing.distribution.movePoi', { name: point.name })}
										onKeyDown={onHandleKey(point.key)}
										onBlur={() => {
											// Leaving the handle puts the POI back; a row moving under it doesn't.
											if (held?.key === point.key && !moving.current) setHeld(null)
										}}
										className="-ml-1 flex cursor-grab items-center rounded p-0.5 text-muted-foreground hover:bg-accent active:cursor-grabbing aria-pressed:bg-accent"
									>
										<GripVertical className="size-4" aria-hidden="true" />
									</button>
								)}
							>
								<PointRow
									// While a POI is held, the times of the old order would mislead.
									point={held ? { ...point, eta: null } : point}
									rank={head.length + index + 1}
									color={color}
									formatTime={formatTime}
								/>
							</SortableRow>
						))}
					</SortableContext>
				</DndContext>
			</ol>
			<p className="sr-only" aria-live="assertive">
				{announcement}
			</p>
			{orderStatus === 'failed' && (
				<p role="alert" className="text-xs text-destructive">
					{t('workspace.routing.distribution.orderTimesFailed')}
				</p>
			)}
			{orderStatus !== null && (
				<Button variant="link" size="sm" className="h-auto px-0" onClick={onRestore}>
					{t('workspace.routing.distribution.restoreOrder')}
				</Button>
			)}
		</div>
	)
}

type Listeners = ReturnType<typeof useSortable>['listeners']

function SortableRow({
	id,
	disabled,
	handle,
	children,
}: {
	id: string
	disabled: boolean
	handle: (listeners: Listeners) => ReactNode
	children: ReactNode
}) {
	const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
		id,
		disabled,
	})
	return (
		<li
			ref={setNodeRef}
			// Hand-rolled: `@dnd-kit/utilities` is only a transitive dependency.
			style={{
				transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
				transition,
			}}
			className={cn('relative flex min-h-6 items-center gap-1', isDragging && 'z-10 opacity-80')}
		>
			{!disabled && handle(listeners)}
			{children}
		</li>
	)
}

function PointRow({
	point,
	rank,
	color,
	formatTime,
	indent = false,
}: {
	point: ProposalPoint
	rank: number
	color: string | undefined
	formatTime: (time: number) => string
	indent?: boolean
}) {
	const { t } = useTranslation()
	const badge = 'shrink-0 whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs'
	const row = (
		<div className="flex min-h-6 min-w-0 flex-1 items-center gap-2">
			<span
				className="flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
				style={{ background: color }}
			>
				{rank}
			</span>
			<span className="min-w-0 flex-1 truncate">{point.name}</span>
			{point.enRoute && (
				<span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
					<Lock className="size-3" aria-hidden="true" />
					{t('workspace.routing.enRoute')}
				</span>
			)}
			{point.pinned && (
				<Pin
					className="size-3.5 text-muted-foreground"
					role="img"
					aria-label={t('workspace.routing.pinned')}
				/>
			)}
			{point.change && (
				<span className={badge}>{t(`workspace.routing.distribution.change.${point.change}`)}</span>
			)}
			<span className="min-w-11 shrink-0 whitespace-nowrap text-right text-xs text-muted-foreground">
				{point.eta === null ? '—' : formatTime(point.eta)}
			</span>
		</div>
	)
	// The head is a list item of its own; a planned stop's item is its sortable row.
	// Under handles, the head keeps its number in line with theirs.
	return point.enRoute ? (
		<li className="flex min-h-6 items-center gap-1">
			{indent && <span aria-hidden="true" className="w-4 shrink-0" />}
			{row}
		</li>
	) : (
		row
	)
}
