import type { OperationPerimeter } from '@faufil/domain'
import {
	OfflineManager,
	type OfflinePack,
	type OfflinePackErrorListener,
	type OfflinePackProgressListener,
} from '@maplibre/maplibre-react-native'

import type { MapStyleId } from './map-styles'
import {
	OFFLINE_PACK_MAX_ZOOM,
	OFFLINE_PACK_MIN_ZOOM,
	OFFLINE_PACK_TILE_COUNT_LIMIT,
	buildOfflinePackMetadata,
	findOfflinePackForOperation,
} from './offline-map-pack'

// Thin wrapper around @maplibre/maplibre-react-native's
// `OfflineManager`, the one file in the app that imports it directly for the "Carte
// hors ligne" feature. Every decision (staleness, size estimate, warn threshold) stays
// in offline-map-pack.ts's pure module — this file is only the native-module-touching
// glue, kept small enough that the map screen's tests can mock it wholesale.

let tileCountLimitApplied = false

// `setTileCountLimit` is a fire-and-forget native call with no query-back — applying it
// once per process, rather than once per download, is enough and avoids a redundant
// native round-trip on every re-download.
function ensureTileCountLimit(): void {
	if (tileCountLimitApplied) return
	OfflineManager.setTileCountLimit(OFFLINE_PACK_TILE_COUNT_LIMIT)
	tileCountLimitApplied = true
}

export async function getOperationPack(operationId: string): Promise<OfflinePack | undefined> {
	const packs = await OfflineManager.getPacks()
	return findOfflinePackForOperation(packs, operationId)
}

// Bundled into one object rather than travelling as separate positional
// parameters: `operationId`/`operationName` are two adjacent same-typed strings that a
// positional call site could silently swap with no type error to catch it.
export interface DownloadOperationPackRequest {
	operationId: string
	operationName: string
	perimeter: OperationPerimeter
	// The packed basemap, both its id (embedded in the Pack's own
	// metadata: offline, the map falls back to it, see basemap-availability.ts)
	// and its resolved style URL, the
	// only thing `createPack` can actually take. Renamed from
	// `planStyleUrl`: the real constraint was never "Plan" specifically, it's "a style
	// that resolves to a URL" — streets, positron or dark, never one of the five raster
	// styles.
	mapStyleId: MapStyleId
	packableStyleUrl: string
}

// Exactly one Pack per Opération: a re-download (stale Périmètre, or simply
// downloading again after deleting) always removes whatever Pack already exists for
// this Opération first. `createPack` mints a fresh, unrelated id on every call, so
// skipping this would silently leave the old Pack's tiles occupying storage with
// nothing in the UI pointing back at them.
export async function downloadOperationPack(
	request: DownloadOperationPackRequest,
	progressListener: OfflinePackProgressListener,
	errorListener: OfflinePackErrorListener,
): Promise<OfflinePack> {
	const { operationId, operationName, perimeter, mapStyleId, packableStyleUrl } = request
	ensureTileCountLimit()
	const existing = await getOperationPack(operationId)
	if (existing) await OfflineManager.deletePack(existing.id)

	return OfflineManager.createPack(
		{
			mapStyle: packableStyleUrl,
			bounds: [perimeter.west, perimeter.south, perimeter.east, perimeter.north],
			minZoom: OFFLINE_PACK_MIN_ZOOM,
			maxZoom: OFFLINE_PACK_MAX_ZOOM,
			// `createPack`'s own `metadata?: Record<string, unknown>` has no declared shape
			// of its own (it round-trips through JSON on the native side) — our own
			// `OfflinePackMetadata` interface is the real contract, enforced back on read by
			// `isOfflinePackMetadata`'s runtime guard, not by this cast.
			metadata: buildOfflinePackMetadata(
				operationId,
				operationName,
				perimeter,
				Date.now(),
				mapStyleId,
			) as unknown as Record<string, unknown>,
		},
		progressListener,
		errorListener,
	)
}

export async function deleteOperationPack(pack: OfflinePack): Promise<void> {
	await OfflineManager.deletePack(pack.id)
}

// The local wipe's offline-map step (see `wipe-local-data.ts`).
// `resetDatabase()`, not a `deletePack` loop over `getPacks()`: it's the vendor's own
// whole-database reset, so it also clears whatever the manager doesn't currently know
// about (e.g. a Pack downloaded in a previous session this process hasn't listed yet) —
// exactly the exhaustiveness a manual per-pack loop can't promise.
export async function resetOfflineMapPacks(): Promise<void> {
	await OfflineManager.resetDatabase()
}

// `getPacks()` only returns Packs the manager already knows about; a Pack found
// this way (app reopened onto one created in a previous session) carries no listener of
// its own yet, unlike one just returned by `downloadOperationPack` above (`createPack`
// registers its listeners internally). The panel calls this once it has resolved an
// existing Pack, so live progress/error events reach it either way.
export function addPackListeners(
	packId: string,
	progressListener: OfflinePackProgressListener,
	errorListener: OfflinePackErrorListener,
): Promise<void> {
	return OfflineManager.addListener(packId, progressListener, errorListener)
}

export function removePackListeners(packId: string): void {
	OfflineManager.removeListener(packId)
}
