import { type AssetStatusCode, assetStatusCodeSchema } from '@faufil/domain'
import { useEffect, useMemo, useState } from 'react'

import {
	EMPTY_MOYEN_FILTER,
	type FilterableMoyen,
	type MoyenFilter,
	excludedMoyenIds,
	isMoyenFilterActive,
	normalizeSearch,
} from '@/lib/moyen-filter'

import type { StatusChip } from './equipes-filter-bar'
import { useMissingOnly } from './use-missing-only'

// Shared: a fresh `new Set()` per render would re-render the parent forever while loading.
const NO_MOYENS: ReadonlySet<string> = new Set()

// Lifecycle order of the chips: `assetStatus.list` returns no particular order.
const lifecycleIndex = (code: AssetStatusCode | null) =>
	code ? assetStatusCodeSchema.options.indexOf(code) : assetStatusCodeSchema.options.length

// The Coordination panel's filter state: status chips plus text. It lives with the panel (lost
// on leaving the tab) but publishes the ruled-out Moyens for the map, emptied on unmount.
export function useEquipesFilter({
	assets,
	teams,
	crew,
	statuses,
	suspended,
	onFilteredOutChange,
}: {
	assets: (FilterableMoyen & { statusId: string | null })[]
	teams: { id: string; name: string }[]
	crew: { assetId: string; userName: string }[]
	statuses: { id: string; code: AssetStatusCode | null; label: string | null; color: string }[]
	// Edit mode shows the whole roster (drag and drop needs every box).
	suspended: boolean
	onFilteredOutChange?: (ids: ReadonlySet<string>) => void
}) {
	const [filter, setFilter] = useState<MoyenFilter>(EMPTY_MOYEN_FILTER)
	// A status chosen then deleted no longer filters nor counts: no chip is left to
	// clear it. `activeCount` adds one for the text.
	const knownStatusIds = new Set(statuses.map((status) => status.id))
	const statusIds = new Set([...filter.statusIds].filter((id) => knownStatusIds.has(id)))
	const activeFilter = suspended ? EMPTY_MOYEN_FILTER : { ...filter, statusIds }
	const only = useMissingOnly(suspended)
	const crewNamesByAsset = new Map<string, string[]>()
	for (const member of crew) {
		const names = crewNamesByAsset.get(member.assetId) ?? []
		names.push(member.userName)
		crewNamesByAsset.set(member.assetId, names)
	}
	const excluded = excludedMoyenIds({
		assets,
		teamNameById: new Map(teams.map((team) => [team.id, team.name])),
		crewNamesByAsset,
		filter: activeFilter,
	})
	only.narrow(assets, excluded)
	// Keyed on content: callers pass a fresh `[]` while loading, a new set would loop.
	const excludedKey = [...excluded].join(',')
	const filteredOut = useMemo(
		() => (excludedKey ? new Set(excludedKey.split(',')) : NO_MOYENS),
		[excludedKey],
	)

	useEffect(() => {
		onFilteredOutChange?.(filteredOut)
	}, [filteredOut, onFilteredOutChange])
	useEffect(() => () => onFilteredOutChange?.(NO_MOYENS), [onFilteredOutChange])
	const orderedStatuses = [...statuses].sort(
		(a, b) => lifecycleIndex(a.code) - lifecycleIndex(b.code),
	)
	const chips: StatusChip[] = orderedStatuses.map((status) => ({
		id: status.id,
		label: status.label ?? '',
		color: status.color,
		count: assets.filter((asset) => asset.statusId === status.id).length,
	}))

	return {
		filter,
		filteredOut,
		filterActive: isMoyenFilterActive(activeFilter) || only.active,
		activeCount: statusIds.size + (normalizeSearch(filter.query) === '' ? 0 : 1) + only.count,
		chips,
		toggleStatus: (statusId: string) =>
			setFilter((current) => {
				const next = new Set(current.statusIds)
				if (next.has(statusId)) next.delete(statusId)
				else next.add(statusId)
				return { ...current, statusIds: next }
			}),
		setQuery: (query: string) => setFilter((current) => ({ ...current, query })),
		clear: only.withClear(() => setFilter(EMPTY_MOYEN_FILTER)),
	}
}
