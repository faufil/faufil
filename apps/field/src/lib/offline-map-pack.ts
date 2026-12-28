import type { OperationPerimeter } from '@faufil/domain'

import { type MapStyleId, isMapStyleId } from './map-styles'

// Pure tile-math and Pack decision logic behind the "Carte hors
// ligne" card (OfflineMapCard.tsx), kept free of any @maplibre/maplibre-react-native
// import so it's unit-testable without a native module — same "liaison.ts split from
// useLiaison.ts" precedent. offline-map-pack-manager.ts is the
// thin OfflineManager wrapper that calls into this.

// The vector "Plan" source's own maxzoom. MapLibre over-zooms cleanly
// past a packed source (labels stay legible), so packing further buys nothing. 14 is
// the ADR's own documented figure for today's planet.json tiles at
// tiles.openfreemap.org/styles/liberty — this implementation session had no outbound
// network access to re-fetch and confirm that TileJSON's live `maxzoom` directly, so
// this is carried over from the ADR rather than independently re-verified; worth a
// quick confirmation against the live style before this ships, and definitely before
// any self-hosted tile server (still out of scope)
// changes what "the source" even is. 0 as the floor: a Pack still has to render
// sensibly zoomed all the way out as well as at street level.
export const OFFLINE_PACK_MIN_ZOOM = 0
export const OFFLINE_PACK_MAX_ZOOM = 14

// `OfflineManager`'s own inherited default (6000) isn't a deliberate product
// choice for Faufil; this is. A département-scale Opération can exceed it (the ticket's
// own worked example), so the ceiling is raised — but still bounded, since an unbounded
// Pack could fill a phone's flash storage from a single Opération.
export const OFFLINE_PACK_TILE_COUNT_LIMIT = 200_000

// Above this estimated tile count, the panel warns before starting rather than
// launching straight into a download that could be several hundred MB on a field crew's
// mobile data. Picked so a ~30×30 km Périmètre (the ticket's own reference size, "de
// l'ordre de la centaine de tuiles") stays silent and a département-scale one warns —
// not derived from any config value, tune after real usage.
export const OFFLINE_PACK_WARN_TILE_COUNT_THRESHOLD = 20_000

function clampLatitude(lat: number): number {
	// Web Mercator is undefined at the poles; MapLibre's own tile math (like every
	// slippy-map viewer) clamps to this bound rather than producing NaN/Infinity tile
	// indices. A Périmètre this close to a pole is not a realistic field Opération —
	// this only guards the arithmetic, it's never a real input in practice.
	const LIMIT = 85.05112878
	return Math.max(-LIMIT, Math.min(LIMIT, lat))
}

function lonToTileX(lon: number, zoom: number): number {
	return Math.floor(((lon + 180) / 360) * 2 ** zoom)
}

function latToTileY(lat: number, zoom: number): number {
	const latRad = (clampLatitude(lat) * Math.PI) / 180
	return Math.floor(
		((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * 2 ** zoom,
	)
}

// Standard slippy-map tile count for a bounding box across a zoom range — the same tile
// math `createPack` uses natively to decide what to fetch, reproduced here so the panel
// can estimate *before* asking the native module to actually start ("une
// estimation est affichée avant le téléchargement").
export function estimateTileCount(
	perimeter: OperationPerimeter,
	minZoom: number = OFFLINE_PACK_MIN_ZOOM,
	maxZoom: number = OFFLINE_PACK_MAX_ZOOM,
): number {
	let total = 0
	for (let zoom = minZoom; zoom <= maxZoom; zoom++) {
		const minX = lonToTileX(perimeter.west, zoom)
		const maxX = lonToTileX(perimeter.east, zoom)
		// Tile Y is inverted (increases southward), so `north` gives the smaller Y.
		const minY = latToTileY(perimeter.north, zoom)
		const maxY = latToTileY(perimeter.south, zoom)
		total += (maxX - minX + 1) * (maxY - minY + 1)
	}
	return total
}

export function exceedsWarnThreshold(tileCount: number): boolean {
	return tileCount > OFFLINE_PACK_WARN_TILE_COUNT_THRESHOLD
}

// A size to show a human, resolved to whichever unit reads best rather than
// always the same one (a 200-tile Pack in Go would be absurd, a 3 Go one in Ko
// unreadable). The *wording* ("Mo" vs "MB") is deliberately left to i18n — see
// `byteSizeMessageKey` below — so this stays locale-free and unit-testable.
export type ByteSizeDisplay =
	| { unit: 'bytes'; value: number }
	| { unit: 'kb' | 'mb' | 'gb'; value: string }

export function toByteSizeDisplay(bytes: number): ByteSizeDisplay {
	if (bytes < 1024) return { unit: 'bytes', value: Math.round(bytes) }
	const units: Array<'kb' | 'mb' | 'gb'> = ['kb', 'mb', 'gb']
	let value = bytes / 1024
	let unitIndex = 0
	while (value >= 1024 && unitIndex < units.length - 1) {
		value /= 1024
		unitIndex++
	}
	// Sub-10 keeps one decimal (2.3 Mo reads better than 2 Mo); double digits and up
	// round to an integer, same "just enough precision" convention as duration.ts.
	return { unit: units[unitIndex] ?? 'gb', value: value.toFixed(value < 10 ? 1 : 0) }
}

export function byteSizeMessageKey(display: ByteSizeDisplay): string {
	switch (display.unit) {
		case 'bytes':
			return 'common.byteSize.bytes'
		case 'kb':
			return 'common.byteSize.kb'
		case 'mb':
			return 'common.byteSize.mb'
		case 'gb':
			return 'common.byteSize.gb'
	}
}

// A Pack's own `metadata` (OfflineManager's user-provided JSON blob,
// round-tripped through the native side as a plain object) carries the Périmètre it was
// downloaded against, so a later PC-side edit can be detected with no server round-trip
// — the phone already holds both values locally. `operationName` is denormalized here
// purely for display (the panel can show "Opération X" even before `operation.get`
// resolves) — never used as an identity key, `operationId` is.
export interface OfflinePackMetadata {
	operationId: string
	operationName: string
	west: number
	south: number
	east: number
	north: number
	// No OfflinePack field carries a creation date (`OfflinePack` only exposes `id`,
	// `bounds`, `metadata`) — this is the panel's only source for the "date" acceptance
	// criterion. Epoch ms, stamped by the caller (offline-map-pack-manager.ts, the one
	// non-pure module allowed a real `Date.now()`) rather than computed in here, so this
	// module stays a pure function of its arguments.
	downloadedAt: number
	// The basemap actually embedded in this Pack (`createPack` only
	// accepts a style *URL*, so this is one of the four vector styles: streets,
	// positron, dark, ign-plan; never a raster one). Optional: a Pack downloaded before this
	// decision never wrote this field at all, and absence isn't malformed, it's old —
	// see `isOfflinePackMetadata` below and `packStyleId` (offline-map-card.ts), both of
	// which read a missing field as "streets", the only style the previous code could pack.
	mapStyleId?: MapStyleId
}

// The native module round-trips `metadata` through `JSON.stringify`/`JSON.parse`
// (OfflineManager.createPack / OfflinePack's own constructor) with no schema of its
// own — this is the runtime guard that keeps a malformed or foreign blob (a Pack this
// code didn't create, or a shape from a future/older app version) from being trusted.
export function isOfflinePackMetadata(value: unknown): value is OfflinePackMetadata {
	if (typeof value !== 'object' || value === null) return false
	const record = value as Record<string, unknown>
	return (
		typeof record.operationId === 'string' &&
		typeof record.operationName === 'string' &&
		typeof record.west === 'number' &&
		typeof record.south === 'number' &&
		typeof record.east === 'number' &&
		typeof record.north === 'number' &&
		typeof record.downloadedAt === 'number' &&
		// Absent entirely reads as "ancien" (tolerated); present but not
		// one of the curated ids is a foreign/corrupted blob (rejected), same discipline
		// as every other field here.
		(record.mapStyleId === undefined ||
			(typeof record.mapStyleId === 'string' && isMapStyleId(record.mapStyleId)))
	)
}

export function buildOfflinePackMetadata(
	operationId: string,
	operationName: string,
	perimeter: OperationPerimeter,
	downloadedAt: number,
	mapStyleId: MapStyleId,
): OfflinePackMetadata {
	return {
		operationId,
		operationName,
		west: perimeter.west,
		south: perimeter.south,
		east: perimeter.east,
		north: perimeter.north,
		downloadedAt,
		mapStyleId,
	}
}

// Exactly one Pack per Opération is ever created (see offline-map-pack-manager.ts's own
// download flow, which deletes a stale/existing one before creating the replacement) —
// `createPack`'s id is natively auto-generated, so `operationId` inside `metadata` is
// the only way to recognise "the Pack for this Opération" among everything `getPacks()`
// returns (which, on a shared device, may include Packs from other Opérations too).
export function findOfflinePackForOperation<T extends { metadata: unknown }>(
	packs: readonly T[],
	operationId: string,
): T | undefined {
	return packs.find(
		(pack) => isOfflinePackMetadata(pack.metadata) && pack.metadata.operationId === operationId,
	)
}

// Every failure path in useOfflineMapPack.ts (initial load, download, delete) ends
// up here rather than repeating `err instanceof Error ? err.message : String(err)` at
// each `catch`: `OfflineManager`'s native calls, like most React Native native-module
// promises, don't guarantee an `Error` instance on rejection.
export function toErrorMessage(err: unknown): string {
	return err instanceof Error ? err.message : String(err)
}
