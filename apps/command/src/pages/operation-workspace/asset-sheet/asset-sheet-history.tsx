import type { AssetSheetEvent, AssetSheetStatus } from '@faufil/domain'
import { type RefObject, useEffect, useId, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { resolveAssetStatusLabel } from '@/lib/asset-status-label'
import { formatClockTime } from '@/lib/operation-planned-end'
import { cn } from '@/lib/utils'

import { eventContent } from './asset-sheet-history-event'
import {
	type BandLayout,
	HISTORY_FILTERS,
	type HistoryFilter,
	groupByDay,
} from './asset-sheet-history-view'
import { dayLabel } from './asset-sheet-trips'

export interface AssetSheetHistoryProps {
	band: BandLayout | null
	colorOf: (status: AssetSheetStatus | null) => string
	filter: HistoryFilter
	onFilter: (filter: HistoryFilter) => void
	events: AssetSheetEvent[]
	state: 'loading' | 'error' | 'ready'
	hasMore: boolean
	onLoadMore: () => void
	now: Date
	selectedId: string | null
	onSelect: (event: AssetSheetEvent) => void
	// The Moyen's fil, where every message of its history was written.
	onOpenThread: (() => void) | null
}

// « Historique » (maquette 2203, capture 08): the statuses of the
// day, the filters, then the events, most recent first, a title per day.
export function AssetSheetHistory(props: AssetSheetHistoryProps) {
	const { t } = useTranslation()
	return (
		<div>
			<div className="flex flex-col gap-3 border-b px-4 pt-3.5 pb-3">
				{props.band && <StatusBand band={props.band} colorOf={props.colorOf} />}
				<fieldset aria-label={t('workspace.assetSheet.history.filters')}>
					<div className="flex flex-wrap gap-1.5">
						{HISTORY_FILTERS.map((filter) => (
							<button
								key={filter}
								type="button"
								aria-pressed={filter === props.filter}
								className={cn(
									'h-[26px] rounded-full border px-2.5 text-[12.8px]',
									filter === props.filter
										? 'border-primary bg-primary text-primary-foreground'
										: 'bg-card hover:bg-muted',
								)}
								onClick={() => props.onFilter(filter)}
							>
								{t(`workspace.assetSheet.history.filter.${filter}`)}
							</button>
						))}
					</div>
				</fieldset>
			</div>
			<EventList {...props} />
		</div>
	)
}

function StatusBand({
	band,
	colorOf,
}: {
	band: BandLayout
	colorOf: AssetSheetHistoryProps['colorOf']
}) {
	const { t, i18n } = useTranslation()
	const clock = (at: Date) => formatClockTime(at, i18n.language)
	return (
		<div className="flex flex-col gap-1">
			<ul
				aria-label={t('workspace.assetSheet.history.band', { time: clock(band.start) })}
				className="flex h-3.5 gap-0.5 overflow-hidden rounded"
			>
				{band.segments.map((segment) => {
					const status =
						(segment.status && resolveAssetStatusLabel(t, segment.status)) ||
						t('workspace.assetSheet.history.noStatus')
					const label = t('workspace.assetSheet.history.segment', {
						status,
						start: clock(segment.startedAt),
						end: clock(segment.endedAt),
					})
					return (
						<li
							key={segment.startedAt.getTime()}
							className="flex min-w-0.5"
							style={{ flex: `${segment.weight} 0 0` }}
						>
							<Tooltip>
								<TooltipTrigger
									type="button"
									aria-label={label}
									className="flex-1 outline-offset-2"
									style={{ background: colorOf(segment.status) }}
								/>
								<TooltipContent>{label}</TooltipContent>
							</Tooltip>
						</li>
					)
				})}
			</ul>
			<div aria-hidden className="relative h-3.5 text-[11.5px] text-muted-foreground">
				{band.ticks.map((tick) => (
					<span
						key={tick.at.getTime()}
						className={cn('absolute whitespace-nowrap', tick.left > 88 && '-translate-x-full')}
						style={{ left: `${tick.left}%` }}
					>
						{clock(tick.at)}
					</span>
				))}
			</div>
		</div>
	)
}

function EventList(props: AssetSheetHistoryProps) {
	const { t, i18n } = useTranslation()
	const listRef = useRef<HTMLDivElement>(null)
	const titleId = useId()
	useKeepReadingPosition(listRef, props.events[0]?.id, props.filter)
	const sentinelRef = useLoadOnScroll(
		props.hasMore && props.state === 'ready',
		props.events.length,
		props.onLoadMore,
	)

	if (props.state === 'error') {
		return (
			<p className="px-4 py-6 text-sm text-destructive">
				{t('workspace.assetSheet.history.loadError')}
			</p>
		)
	}
	if (props.state === 'ready' && props.events.length === 0) {
		return (
			<p className="px-4 py-6 text-sm text-muted-foreground">
				{t('workspace.assetSheet.history.empty')}
			</p>
		)
	}
	const days = groupByDay(props.events)
	return (
		<div ref={listRef} className="py-1.5 [overflow-anchor:none]">
			{days.map(({ day, events }) => (
				<section key={day.since.getTime()} aria-labelledby={`${titleId}-${day.since.getTime()}`}>
					<h3
						id={`${titleId}-${day.since.getTime()}`}
						className="px-4 pt-3 pb-1 text-sm font-semibold"
					>
						{dayLabel(t, day, props.now, i18n.language)}
					</h3>
					<ul>
						{events.map((event) => (
							<EventRow key={event.id} event={event} {...props} />
						))}
					</ul>
				</section>
			))}
			{props.hasMore && (
				<div ref={sentinelRef} className="px-4 py-2">
					<Button variant="outline" size="sm" className="w-full" onClick={props.onLoadMore}>
						{t('workspace.assetSheet.history.loadMore')}
					</Button>
				</div>
			)}
		</div>
	)
}

const TONE = {
	muted: 'text-muted-foreground',
	dispatch: 'text-blue-700 dark:text-blue-400',
	alert: 'text-destructive',
}

function EventRow({
	event,
	selectedId,
	onSelect,
	onOpenThread,
}: AssetSheetHistoryProps & { event: AssetSheetEvent }) {
	const { t, i18n } = useTranslation()
	const content = eventContent(t, event, i18n.language)
	const selected = event.id === selectedId
	const thread = event.code === 'MESSAGE' ? onOpenThread : null
	return (
		<li className={cn(selected && 'bg-muted')} data-testid="history-event">
			<button
				type="button"
				aria-pressed={selected}
				className="flex w-full gap-2.5 px-4 py-2 text-left text-[13.5px] leading-[1.4] hover:bg-muted"
				onClick={() => onSelect(event)}
			>
				<span className="min-w-9 shrink-0 whitespace-nowrap text-[12.8px] leading-[19px] text-muted-foreground">
					{formatClockTime(event.at, i18n.language)}
				</span>
				<content.Icon aria-hidden className={cn('mt-px size-4 shrink-0', TONE[content.tone])} />
				<span className="min-w-0 flex-1">
					{content.title}
					{event.code === 'MESSAGE' && event.urgent && (
						<span className="ml-1.5 text-xs font-semibold text-destructive">
							{t('workspace.assetSheet.history.urgent')}
						</span>
					)}
					{content.detail && (
						<span className="block text-[12.8px] text-muted-foreground">{content.detail}</span>
					)}
				</span>
			</button>
			{thread && (
				<button
					type="button"
					className="-mt-1 pb-2 pl-[78px] text-[12.8px] text-primary hover:underline"
					onClick={thread}
				>
					{t('workspace.assetSheet.history.openThread')}
				</button>
			)}
		</li>
	)
}

// A new event arrives on top without moving what is being read: once scrolled, the
// scroller moves down by the height it added. The browser's own anchoring is off on the
// list (`overflow-anchor: none`) so the two never add up.
function useKeepReadingPosition(
	listRef: RefObject<HTMLDivElement | null>,
	firstId: string | undefined,
	filter: HistoryFilter,
) {
	const previous = useRef({ firstId, filter, height: 0 })
	useLayoutEffect(() => {
		const list = listRef.current
		const scroller = list && scrollerOf(list)
		const height = list?.offsetHeight ?? 0
		const before = previous.current
		previous.current = { firstId, filter, height }
		if (!scroller || before.filter !== filter || !before.firstId || before.firstId === firstId)
			return
		if (scroller.scrollTop > 0) scroller.scrollTop += height - before.height
	})
}

// The next page loads as the end of the list comes into view; the button stays for the keyboard.
// `loaded` re-arms the observer after each page: a short page can leave the end in view.
function useLoadOnScroll(active: boolean, loaded: number, onLoadMore: () => void) {
	const ref = useRef<HTMLDivElement>(null)
	const load = useRef(onLoadMore)
	load.current = onLoadMore
	// biome-ignore lint/correctness/useExhaustiveDependencies: `loaded` re-arms the observer after each page.
	useEffect(() => {
		const node = ref.current
		if (!active || !node || typeof IntersectionObserver === 'undefined') return
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting)) load.current()
		})
		observer.observe(node)
		return () => observer.disconnect()
	}, [active, loaded])
	return ref
}

// The nearest ancestor that scrolls: the sheet, wherever it is mounted.
function scrollerOf(node: HTMLElement): HTMLElement | null {
	for (let parent = node.parentElement; parent; parent = parent.parentElement) {
		if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) return parent
	}
	return null
}
