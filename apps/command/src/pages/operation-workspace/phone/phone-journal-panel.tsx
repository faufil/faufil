import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Download, ListFilter, ScrollText, Search, X } from 'lucide-react'
import { type ReactNode, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { groupJournalEntriesByDay } from '../journal-day-groups'
import { useJournalFeed } from '../use-journal-feed'
import { useOperationWorkspace } from '../workspace-context'
import { type JournalMapTarget, type OnMapIds, journalMapTarget } from './journal-map-target'
import { useJournalScrollAnchor } from './journal-scroll-anchor'
import { PhoneJournalComposer } from './phone-journal-composer'
import { PhoneJournalEntry } from './phone-journal-entry'
import { PhoneJournalExportWindow, PhoneJournalFilterWindow } from './phone-journal-windows'

const ICON_BUTTON =
	'relative flex size-11 items-center justify-center rounded-full text-foreground active:bg-muted'

// The Journal on a phone, the whole screen: search, filter and export at the
// top, the list, then the composer. Same data and rights as the desktop panel (useJournalFeed).
export function PhoneJournalPanel({
	operationId,
	canManage,
	onShowOnMap,
}: {
	operationId: string
	canManage: boolean
	onShowOnMap: (target: JournalMapTarget) => void
}) {
	const { t, i18n } = useTranslation()
	const locale = i18n.language
	const feed = useJournalFeed(operationId)
	const { entries, filter, search } = feed
	const [searchOpen, setSearchOpen] = useState(false)
	const [openWindow, setWindow] = useState<'filter' | 'export' | null>(null)
	const [expandedId, setExpandedId] = useState<string | null>(null)
	const onMap = useOnMapIds(operationId)
	const listRef = useRef<HTMLDivElement>(null)
	const onScroll = useJournalScrollAnchor(listRef, entries)
	const groups = useMemo(() => groupJournalEntriesByDay(entries, locale), [entries, locale])

	function closeSearch() {
		search.setValue('')
		setSearchOpen(false)
	}

	return (
		<div className="flex h-full flex-col">
			<div className="flex flex-none items-center gap-1 border-b py-1 pr-2 pl-4">
				<h2 className="flex-1 text-xl font-semibold">{t('workspace.tabs.journal')}</h2>
				<button
					type="button"
					aria-label={t('workspace.journal.phone.search')}
					aria-pressed={searchOpen}
					onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
					className={ICON_BUTTON}
				>
					<Search className="size-6" />
				</button>
				<button
					type="button"
					aria-label={t('workspace.journal.filter.button')}
					onClick={() => setWindow('filter')}
					className={ICON_BUTTON}
				>
					<ListFilter className="size-6" />
					{filter.activeAxes > 0 && (
						<span className="absolute top-1 right-1 flex size-4.5 items-center justify-center rounded-full bg-primary text-[0.65rem] font-semibold text-primary-foreground tabular-nums">
							{filter.activeAxes}
						</span>
					)}
				</button>
				{canManage && (
					<button
						type="button"
						aria-label={t('workspace.journal.export.button')}
						onClick={() => setWindow('export')}
						className={ICON_BUTTON}
					>
						<Download className="size-6" />
					</button>
				)}
			</div>

			{searchOpen && (
				<div className="relative flex-none border-b px-3 py-2">
					<Search className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground" />
					<input
						// biome-ignore lint/a11y/noAutofocus: opened by the search button, to type at once
						autoFocus
						type="search"
						enterKeyHint="search"
						value={search.value}
						onChange={(event) => search.setValue(event.target.value)}
						placeholder={t('workspace.journal.search.placeholder')}
						aria-label={t('workspace.journal.search.placeholder')}
						className="h-11 w-full rounded-lg border bg-background pr-11 pl-10 text-base"
					/>
					<button
						type="button"
						onClick={closeSearch}
						aria-label={t('workspace.journal.phone.closeSearch')}
						className="absolute top-1/2 right-4 flex size-9 -translate-y-1/2 items-center justify-center text-muted-foreground"
					>
						<X className="size-5" />
					</button>
				</div>
			)}

			<div
				ref={listRef}
				onScroll={onScroll}
				className="min-h-0 flex-1 overflow-y-auto [overflow-anchor:none]"
			>
				<ListState feed={feed}>
					<div
						aria-busy={feed.history.isStale}
						className={cn(feed.history.isStale && 'opacity-50')}
					>
						{groups.map((group) => (
							<section key={group.key}>
								<h3 className="sticky top-0 z-10 border-b bg-muted px-4 py-1.5 text-sm font-semibold first-letter:uppercase">
									{group.label}
								</h3>
								<ul>
									{group.items.map((entry) => (
										<PhoneJournalEntry
											key={entry.id}
											entry={entry}
											locale={locale}
											isLive={feed.liveIds.has(entry.id)}
											expanded={expandedId === entry.id}
											onToggle={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
											mapTarget={journalMapTarget(entry, onMap)}
											onShowOnMap={onShowOnMap}
										/>
									))}
								</ul>
							</section>
						))}
					</div>
				</ListState>
			</div>

			{/* Same rights as the desktop: writing is Admin/Éditeur only, reading open to all. */}
			{canManage && <PhoneJournalComposer composer={feed.composer} />}

			<PhoneJournalFilterWindow
				open={openWindow === 'filter'}
				onOpenChange={(open) => setWindow(open ? 'filter' : null)}
				filter={filter}
			/>
			{canManage && (
				<PhoneJournalExportWindow
					open={openWindow === 'export'}
					onOpenChange={(open) => setWindow(open ? 'export' : null)}
					input={{
						operationId,
						filter: filter.effective,
						filterState: filter.state,
						query: filter.query,
						locale,
					}}
				/>
			)}
		</div>
	)
}

// The list's other states, as on the desktop: « aucun résultat » only after an answer.
function ListState({
	feed,
	children,
}: { feed: ReturnType<typeof useJournalFeed>; children: ReactNode }) {
	const { t } = useTranslation()
	const { history, entries, filter } = feed
	const center = 'flex h-full flex-col items-center justify-center gap-3 p-6 text-center'
	if (history.isError || history.isPending || (history.isStale && entries.length === 0)) {
		return (
			<div className={center}>
				<QueryState
					isLoading={!history.isError}
					isError={history.isError}
					onRetry={history.refetch}
					loadingLabel={t('workspace.journal.loading')}
					errorLabel={t('workspace.journal.loadError')}
				/>
			</div>
		)
	}
	if (entries.length > 0) return children
	return (
		<div className={center}>
			<ScrollText className="size-7 text-muted-foreground" />
			<p className="text-base text-muted-foreground">
				{t(filter.isActive ? 'workspace.journal.emptyFiltered' : 'workspace.journal.empty')}
			</p>
			{filter.isActive && (
				<Button variant="outline" size="lg" onClick={filter.reset}>
					{t('workspace.journal.filter.reset')}
				</Button>
			)}
		</div>
	)
}

// What the map can show: Moyens with a position, POIs and Zones. The same queries as the map,
// so react-query answers from its cache.
function useOnMapIds(operationId: string): OnMapIds {
	const trpc = useTRPC()
	const { data: positions } = useQuery(trpc.position.listCurrent.queryOptions({ operationId }))
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { data: zones } = useQuery(trpc.zone.list.queryOptions({ operationId }))
	return useMemo(
		() => ({
			assetIds: new Set((positions ?? []).map((position) => position.assetId)),
			poiIds: new Set((pois ?? []).filter((poi) => poi.lat != null).map((poi) => poi.id)),
			zoneIds: new Set((zones ?? []).map((zone) => zone.id)),
		}),
		[positions, pois, zones],
	)
}

// The tab on a phone. The Journal covers the map: « Voir sur la carte » asks the map first,
// then opens the tab whose panel sits over it (the map stays mounted).
export function PhoneJournalTab() {
	const ws = useOperationWorkspace()
	const navigate = useNavigate()
	function showOnMap(target: JournalMapTarget) {
		if (target.kind === 'asset') ws.handleViewOnMap(target.id)
		else ws.locatePoiOrZone(target.kind, target.id)
		navigate({
			to:
				target.kind === 'asset'
					? '/operations/$operationId/equipes'
					: '/operations/$operationId/poi',
			params: { operationId: ws.operationId },
			search: (prev) => prev,
		})
	}
	return (
		<PhoneJournalPanel
			operationId={ws.operationId}
			canManage={ws.canManageOps}
			onShowOnMap={showOnMap}
		/>
	)
}
