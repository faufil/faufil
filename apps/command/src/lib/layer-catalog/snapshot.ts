// Shape of the committed layer catalog snapshot (snapshot.json) and the
// pure functions that build it. The script (scripts/layer-catalog.ts)
// imports these; it never duplicates conversion logic.

import {
	type CatalogSourceEntry,
	type RasterTilesDraft,
	type VectorSourceDraft,
	convertCatalogEntry,
} from './convert'

interface SnapshotEntryBase {
	id: string
	type: string
	category: string
	countryIso: string | null
	// [west, south, east, north]
	bbox: [number, number, number, number]
	priority: number
	license: string
	names: { fr: string; en: string }
	// Accent-free, lowercase text the search matches against.
	searchText: string
}

// Raster tiles the browser draws, or a source the server reads.
export type SnapshotEntry = SnapshotEntryBase &
	(
		| { kind: 'raster-tiles'; draft: RasterTilesDraft }
		| { kind: 'vector-source'; draft: VectorSourceDraft }
	)

export interface Snapshot {
	generatedAt: string
	source: string
	entries: SnapshotEntry[]
}

// Same normalization for the indexed text and for the typed query, so « hopital »
// finds « hôpital ».
export function normalizeSearchText(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

// Entries the app cannot display (or whose licence is not verified yet) never
// reach the snapshot. OSM Editor Layer Index and geoBoundaries families:
// licence unchecked.
const EXCLUDED_ID_PATTERNS = [/-eli-/, /geoboundaries/]

export type SnapshotEntryResult = { ok: true; entry: SnapshotEntry } | { ok: false; reason: string }

export function buildSnapshotEntry(raw: CatalogSourceEntry): SnapshotEntryResult {
	if (EXCLUDED_ID_PATTERNS.some((pattern) => pattern.test(raw.id))) {
		return { ok: false, reason: 'excluded-family' }
	}
	const converted = convertCatalogEntry(raw)
	if (converted.kind === 'unsupported') return { ok: false, reason: converted.reason }
	if (!raw.bbox) return { ok: false, reason: 'no-bbox' }

	const names = {
		fr: raw.i18n?.fr?.name ?? raw.name,
		en: raw.i18n?.en?.name ?? raw.name,
	}
	const searchText = normalizeSearchText(
		[
			names.fr,
			names.en,
			raw.name,
			raw.category,
			raw.country_iso ?? '',
			raw.attribution,
			...(raw.tags ?? []),
		].join(' '),
	)

	const base: SnapshotEntryBase = {
		id: raw.id,
		type: raw.type,
		category: raw.category,
		countryIso: raw.country_iso ?? null,
		bbox: raw.bbox,
		priority: raw.priority ?? 0,
		license: raw.license,
		names,
		searchText,
	}
	return {
		ok: true,
		entry:
			converted.kind === 'raster-tiles'
				? { ...base, kind: converted.kind, draft: converted.draft }
				: { ...base, kind: converted.kind, draft: converted.draft },
	}
}

export interface SnapshotBuildSummary {
	read: number
	converted: number
	rejected: Record<string, number>
}

export function buildSnapshot(
	rawEntries: CatalogSourceEntry[],
	meta: { generatedAt: string; source: string },
): { snapshot: Snapshot; summary: SnapshotBuildSummary } {
	const entries: SnapshotEntry[] = []
	const rejected: Record<string, number> = {}
	for (const raw of rawEntries) {
		const result = buildSnapshotEntry(raw)
		if (result.ok) entries.push(result.entry)
		else rejected[result.reason] = (rejected[result.reason] ?? 0) + 1
	}
	entries.sort((a, b) => a.id.localeCompare(b.id))
	return {
		snapshot: { ...meta, entries },
		summary: { read: rawEntries.length, converted: entries.length, rejected },
	}
}
