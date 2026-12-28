// searchSnapshot: the single entry point the add-layer
// window uses. An empty query lists the whole catalog, `category` narrows it.
// Ordering: text match first (accent-free, every typed word must match),
// then sources whose rectangle intersects the Operation's Périmètre (smallest
// rectangle first, so local data beats worldwide data), then the catalog's
// editorial `priority`. Rectangle intersection only, no exact geometry.

import type { RasterTilesDraft, VectorSourceDraft } from './convert'
import { type Snapshot, type SnapshotEntry, normalizeSearchText } from './snapshot'

export interface SuggestionPerimeter {
	west: number
	south: number
	east: number
	north: number
}

interface SuggestionBase {
	id: string
	category: string
	license: string
	// 'world', an ISO country code, or 'regional'.
	coverage: string
}

export type MapLayerSuggestion = SuggestionBase &
	(
		| { kind: 'raster-tiles'; draft: RasterTilesDraft & { name: string } }
		| { kind: 'vector-source'; draft: VectorSourceDraft & { name: string } }
	)

export type SuggestionKind = MapLayerSuggestion['kind']

const WORLD_LONGITUDE_SPAN = 300

function area([west, south, east, north]: SnapshotEntry['bbox']): number {
	return (east - west) * (north - south)
}

function intersects(bbox: SnapshotEntry['bbox'], perimeter: SuggestionPerimeter): boolean {
	const [west, south, east, north] = bbox
	return (
		west <= perimeter.east &&
		east >= perimeter.west &&
		south <= perimeter.north &&
		north >= perimeter.south
	)
}

function coverageOf(entry: SnapshotEntry): string {
	const [west, , east] = entry.bbox
	if (east - west >= WORLD_LONGITUDE_SPAN) return 'world'
	return entry.countryIso ?? 'regional'
}

function toSuggestion(entry: SnapshotEntry, language: 'fr' | 'en'): MapLayerSuggestion {
	const base: SuggestionBase = {
		id: entry.id,
		category: entry.category,
		license: entry.license,
		coverage: coverageOf(entry),
	}
	const name = entry.names[language]
	return entry.kind === 'raster-tiles'
		? { ...base, kind: entry.kind, draft: { ...entry.draft, name } }
		: { ...base, kind: entry.kind, draft: { ...entry.draft, name } }
}

export interface SearchOptions {
	perimeter?: SuggestionPerimeter | null
	locale: string
	category?: string | null
	// The kinds this user may add (an Éditeur adds no tiles, the Organization tier no vector).
	kinds?: readonly SuggestionKind[]
}

export function searchSnapshot(
	snapshot: Pick<Snapshot, 'entries'>,
	query: string,
	options: SearchOptions,
): MapLayerSuggestion[] {
	const words = normalizeSearchText(query).split(/\s+/).filter(Boolean)
	const perimeter = options.perimeter ?? null

	const ranked = snapshot.entries
		.filter((entry) => !options.kinds || options.kinds.includes(entry.kind))
		.filter((entry) => !options.category || entry.category === options.category)
		.filter((entry) => words.every((word) => entry.searchText.includes(word)))
		.map((entry) => ({
			entry,
			local: perimeter ? intersects(entry.bbox, perimeter) : false,
		}))
		.sort((a, b) => {
			if (a.local !== b.local) return a.local ? -1 : 1
			if (a.local && b.local) {
				const areaDiff = area(a.entry.bbox) - area(b.entry.bbox)
				if (areaDiff !== 0) return areaDiff
			}
			if (a.entry.priority !== b.entry.priority) return b.entry.priority - a.entry.priority
			return a.entry.id.localeCompare(b.entry.id)
		})

	const language = options.locale.toLowerCase().startsWith('fr') ? 'fr' : 'en'
	return ranked.map(({ entry }) => toSuggestion(entry, language))
}
