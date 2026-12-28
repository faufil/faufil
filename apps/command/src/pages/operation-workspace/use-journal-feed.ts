import type { LogEntryLevel } from '@faufil/domain'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSubscription } from '@trpc/tanstack-react-query'
import { useEffect, useMemo, useState } from 'react'

import { useTRPC } from '@/lib/trpc'

import type { LogEntryRow } from './journal-entry-row'
import {
	EMPTY_JOURNAL_FILTER,
	type JournalFilterState,
	countActiveJournalFilterAxes,
	toLogEntryFilter,
} from './journal-filter'
import { matchesJournalFilter, mergeLiveJournalEntries } from './journal-live-entries'

// Manual entries only ever pick from these two (a manual entry has
// no addressed target to be PUBLIC/external to) — `system` entries can also
// carry the wider `OPERATION`/`PUBLIC` tiers, rendered read-only.
export type ManualVisibility = 'ORGANIZATION' | 'OPERATION'

export const MANUAL_VISIBILITY_OPTIONS: readonly ManualVisibility[] = ['ORGANIZATION', 'OPERATION']

// Debounced against the same rhythm as the map search box
// (map-search-bar.tsx's `DEBOUNCE_MS`), not re-derived.
const SEARCH_DEBOUNCE_MS = 250

// What the Journal shows and writes, shared by the desktop panel and the phone one
// (the same data, each layout its own components).
export function useJournalFeed(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [draft, setDraft] = useState('')
	const [visibility, setVisibility] = useState<ManualVisibility>('ORGANIZATION')
	// Optional operator-chosen severity on the same TAK ladder;
	// null = no level, the entry renders without a severity chip.
	const [composerLevel, setComposerLevel] = useState<LogEntryLevel | null>(null)

	// The Filtrer menu's own state, plus the search box (debounced separately:
	// the search box updates on every keystroke, the query sent to the server lags
	// behind it). `effectiveFilter` is undefined whenever both are empty, so an
	// untouched panel queries `logEntry.list` exactly as it did before this ticket.
	const [filterState, setFilterState] = useState<JournalFilterState>(EMPTY_JOURNAL_FILTER)
	const [searchInput, setSearchInput] = useState('')
	const [debouncedQuery, setDebouncedQuery] = useState('')
	useEffect(() => {
		const handle = setTimeout(() => setDebouncedQuery(searchInput.trim()), SEARCH_DEBOUNCE_MS)
		return () => clearTimeout(handle)
	}, [searchInput])
	const effectiveFilter = useMemo(
		() => toLogEntryFilter(filterState, debouncedQuery),
		[filterState, debouncedQuery],
	)

	function resetFilter() {
		setFilterState(EMPTY_JOURNAL_FILTER)
		setSearchInput('')
	}

	// Newest first: the backend now orders `list` descending, so `history`
	// already arrives most-recent-first; live entries go to their place.
	// A new filter or search keeps the previous list on screen, dimmed, until
	// the server answers (`isPlaceholderData`): « aucun résultat » only ever means an
	// empty answer, never a request still on its way.
	const history = useQuery({
		...trpc.logEntry.list.queryOptions({ operationId, filter: effectiveFilter }),
		placeholderData: keepPreviousData,
	})

	// Entries received live via `logEntry.subscribe` (a dedicated,
	// per-row-visibility-checked subscription, not the generic `realtime.subscribe`).
	// Kept apart from `history` and merged over every answer, so an entry that
	// arrives while a request is on its way is not overwritten by it. `liveIds` tracks
	// which rows arrived over the wire so only those animate in.
	const [liveEntries, setLiveEntries] = useState<LogEntryRow[]>([])
	const [liveIds, setLiveIds] = useState<ReadonlySet<string>>(() => new Set())
	const entries = useMemo(
		() => mergeLiveJournalEntries(history.data ?? [], liveEntries, effectiveFilter),
		[history.data, liveEntries, effectiveFilter],
	)
	useSubscription(
		trpc.logEntry.subscribe.subscriptionOptions(
			{ operationId },
			{
				onData: (event) => {
					// A live entry that doesn't satisfy the active filter must not
					// insert (§4). The merge above checks again against whatever filter is
					// active when it is shown.
					if (!matchesJournalFilter(event, effectiveFilter)) return
					setLiveEntries((current) => [...current, event])
					setLiveIds((current) => new Set(current).add(event.id))
				},
			},
		),
	)

	const createEntry = useMutation(
		trpc.logEntry.create.mutationOptions({
			// The live subscription above already prepends the new entry for every
			// connected client — this is cache hygiene for a later remount, not
			// what makes a sent entry show up immediately.
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.logEntry.list.queryKey({ operationId }),
				}),
		}),
	)

	function send() {
		if (!draft.trim()) return
		createEntry.mutate({
			operationId,
			content: draft.trim(),
			visibility,
			level: composerLevel ?? undefined,
		})
		setDraft('')
	}

	return {
		entries,
		liveIds,
		history: {
			isPending: history.isPending,
			isStale: history.isPlaceholderData,
			isError: history.isError,
			refetch: () => void history.refetch(),
		},
		filter: {
			state: filterState,
			setState: setFilterState,
			activeAxes: countActiveJournalFilterAxes(filterState),
			isActive: effectiveFilter !== undefined,
			effective: effectiveFilter,
			query: debouncedQuery,
			reset: resetFilter,
		},
		search: { value: searchInput, setValue: setSearchInput },
		composer: {
			draft,
			setDraft,
			visibility,
			setVisibility,
			level: composerLevel,
			setLevel: setComposerLevel,
			canSend: !!draft.trim() && !createEntry.isPending,
			send,
		},
	}
}

export type JournalFeed = ReturnType<typeof useJournalFeed>
