import { useQuery } from '@tanstack/react-query'
import { MapPin, Plus, Search, Truck, X } from 'lucide-react'
import {
	type KeyboardEvent as ReactKeyboardEvent,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'
import type { PoiRow } from './dialogs'
import { type MoyenSearchItem, matchOperationEntities } from './map-search-filter'

export type { MoyenSearchItem }

// The App PC map search bar. A single input over the Operation Workspace map
// that returns, in two sections, the Operation's own **entities** filtered client-side by name
// (Moyens + POIs, the two located, action-defined kinds), then geocoded **places** (tRPC
// `geocode.search`, debounced). A place can be flown to and added as a POI (create-then-edit);
// an entity is flown to and selected. Keyboard-navigable (↑/↓/Enter/Escape). An `unavailable`
// geocoder returns `[]`, never an error: « Lieux » stays empty, no special case here.

interface Props {
	operationId: string
	// Located Moyens (an Asset with a current position) — the only ones with a flyTo
	// target. Precomputed by the map (it owns the live positions).
	moyens: MoyenSearchItem[]
	pois: PoiRow[]
	// Whether "Ajouter en POI" is offered — gated on the same edit right as the
	// blank-map "Créer un POI ici" (an Observateur searches + flies to, but can't add).
	canAddPoi: boolean
	// The current bias point for the geocoder (map centre / op perimeter),
	// snapshotted when the debounced term fires. Stable identity (parent useCallback).
	getFocus: () => { lat: number; lon: number } | undefined
	onFlyTo: (lat: number, lon: number) => void
	onSelectMoyen: (id: string) => void
	onSelectPoi: (poi: PoiRow) => void
	onAddPlaceAsPoi: (name: string, lat: number, lon: number) => void
	onDone?: () => void // A result chosen or added as a POI: the desktop folds the search.
}

const MIN_QUERY_LENGTH = 2
const DEBOUNCE_MS = 250
const MAX_ENTITY_RESULTS = 8

type ResultRow =
	| { kind: 'place'; key: string; label: string; sub: string | null; lat: number; lon: number }
	| { kind: 'moyen'; key: string; label: string; id: string; lat: number; lon: number }
	| { kind: 'poi'; key: string; label: string; poi: PoiRow; lat: number; lon: number }

export function MapSearchBar({
	operationId,
	moyens,
	pois,
	canAddPoi,
	getFocus,
	onFlyTo,
	onSelectMoyen,
	onSelectPoi,
	onAddPlaceAsPoi,
	onDone,
}: Props) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const listboxId = useId()

	const [query, setQuery] = useState('')
	const [term, setTerm] = useState<{ q: string; focus?: { lat: number; lon: number } } | null>(null)
	const [activeIndex, setActiveIndex] = useState(0)
	const containerRef = useRef<HTMLDivElement>(null)

	// Debounce the geocoder term (and snapshot the focus with it, so panning during
	// the wait doesn't churn the query key). The client entity filter below runs off
	// the raw query for instant feedback.
	useEffect(() => {
		const q = query.trim()
		if (q.length < MIN_QUERY_LENGTH) {
			setTerm(null)
			return
		}
		const handle = setTimeout(() => setTerm({ q, focus: getFocus() }), DEBOUNCE_MS)
		return () => clearTimeout(handle)
	}, [query, getFocus])

	const placesQuery = useQuery({
		...trpc.geocode.search.queryOptions({
			query: term?.q ?? '',
			focus: term?.focus,
			operationId,
		}),
		enabled: term !== null,
	})

	const normalizedQuery = query.trim().toLowerCase()
	const open = normalizedQuery.length >= MIN_QUERY_LENGTH

	const entityRows = useMemo<ResultRow[]>(() => {
		if (!open) return []
		const matched = matchOperationEntities(query, moyens, pois, MAX_ENTITY_RESULTS)
		const moyenRows: ResultRow[] = matched.moyens.map((moyen) => ({
			kind: 'moyen',
			key: `moyen-${moyen.id}`,
			label: moyen.name,
			id: moyen.id,
			lat: moyen.lat,
			lon: moyen.lon,
		}))
		const poiRows: ResultRow[] = matched.pois.map((poi) => ({
			kind: 'poi',
			key: `poi-${poi.id}`,
			label: poi.name,
			poi,
			lat: poi.lat,
			lon: poi.lon,
		}))
		return [...moyenRows, ...poiRows]
	}, [open, query, moyens, pois])

	const placeRows = useMemo<ResultRow[]>(() => {
		const results = placesQuery.data ?? []
		return results.map((result, index) => ({
			kind: 'place',
			key: `place-${index}-${result.lat}-${result.lon}`,
			label: result.label,
			sub: result.context,
			lat: result.lat,
			lon: result.lon,
		}))
	}, [placesQuery.data])

	// One flat list for ↑/↓: the Operation's Moyens and POIs first, then places.
	const rows = useMemo(() => [...entityRows, ...placeRows], [entityRows, placeRows])

	// Keep the active row in range as results stream in / the query changes.
	useEffect(() => {
		setActiveIndex((index) => (index >= rows.length ? 0 : index))
	}, [rows.length])

	const close = useCallback(() => {
		setQuery('')
		setTerm(null)
		setActiveIndex(0)
	}, [])

	function activate(row: ResultRow) {
		onFlyTo(row.lat, row.lon)
		if (row.kind === 'moyen') onSelectMoyen(row.id)
		else if (row.kind === 'poi') onSelectPoi(row.poi)
		// A place just flies to; the explicit "Ajouter en POI" button adds it.
		close()
		onDone?.()
	}

	function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
		if (event.key === 'Escape') {
			close()
			return
		}
		if (!open || rows.length === 0) return
		if (event.key === 'ArrowDown') {
			event.preventDefault()
			setActiveIndex((index) => (index + 1) % rows.length)
		} else if (event.key === 'ArrowUp') {
			event.preventDefault()
			setActiveIndex((index) => (index - 1 + rows.length) % rows.length)
		} else if (event.key === 'Enter') {
			const row = rows[activeIndex]
			if (row) {
				event.preventDefault()
				activate(row)
			}
		}
	}

	// Dismiss on outside click, matching the map's other overlays.
	useEffect(() => {
		if (!open) return
		function onPointerDown(event: MouseEvent) {
			if (!containerRef.current?.contains(event.target as Node)) close()
		}
		window.addEventListener('mousedown', onPointerDown)
		return () => window.removeEventListener('mousedown', onPointerDown)
	}, [open, close])

	// The geocode leg is settled once its debounced term has fired and the query
	// isn't in flight; until then we show "searching…" rather than a premature
	// "no results" (entities, filtered instantly, still show as they match).
	const geocodePending = open && (term === null || placesQuery.isFetching)
	const showDropdown = open
	const noResults = open && !geocodePending && rows.length === 0
	const showSearching = geocodePending && placeRows.length === 0

	function optionId(index: number) {
		return `${listboxId}-option-${index}`
	}

	return (
		// Placement on the map: MapSearchPlacement, map-search-placement.tsx.
		<div ref={containerRef} className="w-full">
			<div className="flex items-center gap-2 rounded-lg bg-popover px-3 py-2 text-popover-foreground shadow-md ring-1 ring-foreground/10">
				<Search className="size-4 shrink-0 text-muted-foreground" />
				<input
					type="text"
					role="combobox"
					aria-expanded={showDropdown}
					aria-controls={listboxId}
					aria-activedescendant={
						showDropdown && rows[activeIndex] ? optionId(activeIndex) : undefined
					}
					aria-label={t('workspace.mapSearch.label')}
					autoComplete="off"
					value={query}
					onChange={(event) => {
						setQuery(event.target.value)
						setActiveIndex(0)
					}}
					onKeyDown={handleKeyDown}
					placeholder={t('workspace.mapSearch.placeholder')}
					className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
				/>
				{query && (
					<button
						type="button"
						aria-label={t('workspace.mapSearch.clear')}
						className="shrink-0 text-muted-foreground hover:text-foreground"
						onClick={close}
					>
						<X className="size-4" />
					</button>
				)}
			</div>

			{showDropdown && (
				<div
					id={listboxId}
					// biome-ignore lint/a11y/useSemanticElements: an ARIA combobox listbox popup (rich options + inline actions) is not a native <select>.
					role="listbox"
					tabIndex={-1}
					aria-label={t('workspace.mapSearch.resultsLabel')}
					className="mt-1 max-h-80 overflow-y-auto rounded-lg bg-popover py-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
				>
					{entityRows.length > 0 && (
						<div className="px-3 pt-1 pb-0.5 text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground">
							{t('workspace.mapSearch.sectionEntities')}
						</div>
					)}
					{entityRows.map((row, localIndex) => {
						const index = localIndex
						const active = index === activeIndex
						return (
							<div
								key={row.key}
								id={optionId(index)}
								// biome-ignore lint/a11y/useSemanticElements: an ARIA listbox option with rich content is not a native <option>.
								role="option"
								tabIndex={-1}
								aria-selected={active}
								onMouseEnter={() => setActiveIndex(index)}
							>
								<button
									type="button"
									className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm ${active ? 'bg-accent' : ''}`}
									onClick={() => activate(row)}
								>
									{row.kind === 'moyen' ? (
										<Truck className="size-4 shrink-0 text-muted-foreground" />
									) : (
										<MapPin className="size-4 shrink-0 text-muted-foreground" />
									)}
									<span className="min-w-0 flex-1 truncate">{row.label}</span>
									<span className="shrink-0 text-xs text-muted-foreground">
										{row.kind === 'moyen'
											? t('workspace.mapSearch.moyenBadge')
											: t('workspace.mapSearch.poiBadge')}
									</span>
								</button>
							</div>
						)
					})}

					{placeRows.length > 0 && (
						<div className="px-3 pt-2 pb-0.5 text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground">
							{t('workspace.mapSearch.sectionPlaces')}
						</div>
					)}
					{placeRows.map((row, localIndex) => {
						const index = entityRows.length + localIndex
						const active = index === activeIndex
						return (
							<div
								key={row.key}
								id={optionId(index)}
								// biome-ignore lint/a11y/useSemanticElements: an ARIA listbox option with rich content + an inline action is not a native <option>.
								role="option"
								tabIndex={-1}
								aria-selected={active}
								className={`flex items-center gap-2 px-3 py-1.5 text-sm ${active ? 'bg-accent' : ''}`}
								onMouseEnter={() => setActiveIndex(index)}
							>
								<MapPin className="size-4 shrink-0 text-muted-foreground" />
								<button
									type="button"
									className="min-w-0 flex-1 text-left"
									onClick={() => activate(row)}
								>
									<span className="block truncate">{row.label}</span>
									{row.kind === 'place' && row.sub && (
										<span className="block truncate text-xs text-muted-foreground">{row.sub}</span>
									)}
								</button>
								{canAddPoi && (
									<button
										type="button"
										aria-label={t('workspace.mapSearch.addAsPoi')}
										title={t('workspace.mapSearch.addAsPoi')}
										className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-background hover:text-foreground"
										onClick={() => {
											onAddPlaceAsPoi(row.label, row.lat, row.lon)
											close()
											onDone?.()
										}}
									>
										<Plus className="size-3.5" />
									</button>
								)}
							</div>
						)
					})}

					{showSearching && (
						<div className="px-3 py-2 text-sm text-muted-foreground">
							{t('workspace.mapSearch.searching')}
						</div>
					)}
					{noResults && (
						<div className="px-3 py-2 text-sm text-muted-foreground">
							{t('workspace.mapSearch.noResults')}
						</div>
					)}
				</div>
			)}
		</div>
	)
}
