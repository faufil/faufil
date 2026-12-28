// The catalog pane of « Ajouter un calque » (design 1514, screen 4):
// search and parent Calque on top, categories with their counts on the left,
// cards on the right, file import and custom tile address below. Tiles are
// added through `create` and the window stays open; a source the server reads
// is handed to the import wizard (`onImportSource`).

import type { LayerImportUrlSource } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { Grid2x2, Search, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { countCatalogCategories } from '@/lib/layer-catalog/catalog-load'
import { catalogSnapshotQuery } from '@/lib/layer-catalog/catalog-query'
import { importSourceOf } from '@/lib/layer-catalog/convert-vector'
import {
	type MapLayerSuggestion,
	type SuggestionKind,
	type SuggestionPerimeter,
	searchSnapshot,
} from '@/lib/layer-catalog/search'

import { type CardState, CatalogCard, CategoryList } from './catalog-view'
import type { MapLayerFieldValues } from './shared'

const PREFIX = 'mapLayers.catalog'
export const DEFAULT_OPACITY = 100
// Cards drawn at once; « Afficher plus » adds as many again.
const PAGE_SIZE = 60

// A catalog source the server reads, handed to the import wizard.
export interface CatalogImportPick {
	source: LayerImportUrlSource
	name: string
	parentLayerId: string | null
}

export type CreateTiles = (
	values: MapLayerFieldValues,
	parentLayerId: string | null,
) => Promise<unknown>

export interface CatalogPaneProps {
	open: boolean
	// The Operation's Périmètre: ranks local sources first, bounds an Overpass query.
	perimeter?: SuggestionPerimeter | null
	existingUrlTemplates: Set<string>
	// Tiles (Admin only). Absent: no tile source is offered.
	create?: CreateTiles
	// The custom tile address (Admin only).
	allowCustom: boolean
	// Sources the server reads (Operation tier). Absent: none is offered.
	onImportSource?: (pick: CatalogImportPick) => void
	onImportFile?: (parentLayerId: string | null) => void
	// The Calques a new source can go in (« Dans »), Operation tier only.
	parentLayers?: Array<{ id: string; name: string }>
}

function cardStateOf(
	suggestion: MapLayerSuggestion,
	context: { pendingId: string | null; existing: Set<string>; hasPerimeter: boolean },
): CardState {
	if (context.pendingId === suggestion.id) return 'pending'
	if (suggestion.kind === 'raster-tiles') {
		return context.existing.has(suggestion.draft.urlTemplate) ? 'added' : 'ready'
	}
	if (suggestion.draft.source.format === 'overpass' && !context.hasPerimeter) {
		return 'needs-perimeter'
	}
	return 'ready'
}

function CatalogResults({
	results,
	cardState,
	onAdd,
}: {
	results: MapLayerSuggestion[]
	cardState: (suggestion: MapLayerSuggestion) => CardState
	onAdd: (suggestion: MapLayerSuggestion) => void
}) {
	const { t } = useTranslation()
	const [shown, setShown] = useState(PAGE_SIZE)
	if (results.length === 0) {
		return <p className="text-sm text-muted-foreground">{t(`${PREFIX}.empty`)}</p>
	}
	return (
		<div className="flex flex-col gap-3">
			<ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{results.slice(0, shown).map((suggestion) => (
					<CatalogCard
						key={suggestion.id}
						suggestion={suggestion}
						state={cardState(suggestion)}
						onAdd={() => onAdd(suggestion)}
					/>
				))}
			</ul>
			{results.length > shown && (
				<Button
					type="button"
					variant="outline"
					className="self-center"
					onClick={() => setShown((count) => count + PAGE_SIZE)}
				>
					{t(`${PREFIX}.showMore`)}
				</Button>
			)}
		</div>
	)
}

export function CatalogPane({
	open,
	perimeter,
	existingUrlTemplates,
	create,
	allowCustom,
	onImportSource,
	onImportFile,
	parentLayers,
	onCustom,
}: CatalogPaneProps & { onCustom: () => void }) {
	const { t, i18n } = useTranslation()
	const [query, setQuery] = useState('')
	const [category, setCategory] = useState<string | null>(null)
	const [parentLayerId, setParentLayerId] = useState<string | null>(null)
	const [pendingId, setPendingId] = useState<string | null>(null)
	const [addedCount, setAddedCount] = useState(0)
	const [failed, setFailed] = useState(false)
	const { data: snapshot } = useQuery({ ...catalogSnapshotQuery, enabled: open })

	const kinds = useMemo(() => {
		const allowed: SuggestionKind[] = []
		if (create) allowed.push('raster-tiles')
		if (onImportSource) allowed.push('vector-source')
		return allowed
	}, [create, onImportSource])
	const categories = useMemo(
		() => (snapshot ? countCatalogCategories(snapshot, kinds) : []),
		[snapshot, kinds],
	)
	const results = useMemo(
		() =>
			snapshot
				? searchSnapshot(snapshot, query.trim(), {
						perimeter,
						locale: i18n.language,
						category,
						kinds,
					})
				: [],
		[snapshot, query, perimeter, i18n.language, category, kinds],
	)

	async function add(suggestion: MapLayerSuggestion) {
		if (suggestion.kind === 'vector-source') {
			const source = importSourceOf(suggestion.draft.source, perimeter)
			if (source) onImportSource?.({ source, name: suggestion.draft.name, parentLayerId })
			return
		}
		if (!create) return
		setPendingId(suggestion.id)
		setFailed(false)
		try {
			const { name, sourceLabel, urlTemplate, attribution, legendUrl } = suggestion.draft
			await create(
				{ name, sourceLabel, urlTemplate, attribution, legendUrl, defaultOpacity: DEFAULT_OPACITY },
				parentLayerId,
			)
			setAddedCount((count) => count + 1)
		} catch {
			setFailed(true)
		} finally {
			setPendingId(null)
		}
	}

	const total = categories.reduce((sum, item) => sum + item.count, 0)
	const context = { pendingId, existing: existingUrlTemplates, hasPerimeter: Boolean(perimeter) }

	return (
		<>
			<div className="flex items-center gap-4 border-b px-6 py-4 pr-14">
				<DialogTitle className="shrink-0">{t(`${PREFIX}.title`)}</DialogTitle>
				<div className="relative flex-1">
					<Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
					<Input
						type="search"
						aria-label={t(`${PREFIX}.searchLabel`)}
						autoComplete="off"
						placeholder={t(`${PREFIX}.searchPlaceholder`)}
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						className="pl-8"
					/>
				</div>
				{parentLayers && (
					<div className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
						<label htmlFor="catalog-parent">{t(`${PREFIX}.parent`)}</label>
						<Select
							id="catalog-parent"
							className="w-48"
							value={parentLayerId ?? ''}
							onChange={(event) => setParentLayerId(event.target.value || null)}
						>
							<option value="">{t(`${PREFIX}.root`)}</option>
							{parentLayers.map((layer) => (
								<option key={layer.id} value={layer.id}>
									{layer.name}
								</option>
							))}
						</Select>
					</div>
				)}
			</div>
			<div className="grid min-h-0 flex-1 grid-cols-[14rem_1fr]">
				<div className="overflow-y-auto border-r p-3">
					<CategoryList
						total={total}
						categories={categories}
						value={category}
						onChange={setCategory}
					/>
				</div>
				<div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
					{failed && (
						<p role="alert" className="text-sm text-destructive">
							{t(`${PREFIX}.addError`)}
						</p>
					)}
					{snapshot && (
						<CatalogResults
							key={`${query}|${category}`}
							results={results}
							cardState={(suggestion) => cardStateOf(suggestion, context)}
							onAdd={(suggestion) => void add(suggestion)}
						/>
					)}
				</div>
			</div>
			<div className="flex items-center gap-4 border-t px-6 py-3 text-sm">
				{onImportFile && (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={() => onImportFile(parentLayerId)}
					>
						<Upload />
						{t(`${PREFIX}.importFile`)}
					</Button>
				)}
				{allowCustom && create && (
					<Button type="button" variant="ghost" size="sm" onClick={onCustom}>
						<Grid2x2 />
						{t(`${PREFIX}.custom`)}
					</Button>
				)}
				{addedCount > 0 && (
					<span className="ml-auto text-muted-foreground">
						{t(`${PREFIX}.addedCount`, { count: addedCount })}
					</span>
				)}
			</div>
		</>
	)
}
