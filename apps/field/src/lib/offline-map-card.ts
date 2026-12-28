import type { OperationPerimeter } from '@faufil/domain'

import { exceedsPackLimit } from './ign-plan-offline'
import type { MapStyleId } from './map-styles'
import {
	type OfflinePackMetadata,
	estimateTileCount,
	exceedsWarnThreshold,
} from './offline-map-pack'
import { type PerimeterChange, perimeterChange } from './offline-pack-change'

// The states of the « Carte hors ligne » line and its zone sheet, plus the wait
// for the native module. Pure, so each state has its own test without a native module.
export type OfflineMapCardState =
	| { kind: 'loading' }
	// Télécharger. `large`: warn before downloading.
	| { kind: 'to-download'; styleId: MapStyleId; large: boolean }
	| { kind: 'downloading'; styleId: MapStyleId; percent: number; sizeBytes: number }
	| { kind: 'ready'; styleId: MapStyleId; sizeBytes: number; downloadedAt: number }
	// The pack no longer matches the Périmètre (offline-pack-change.ts).
	| { kind: 'perimeter-changed'; styleId: MapStyleId; change: PerimeterChange }
	// `percent` is null when `createPack` itself failed: no pack was written.
	| { kind: 'interrupted'; styleId: MapStyleId; percent: number | null }
	// The chosen basemap is a raster one: `createPack` only takes a style URL.
	| { kind: 'not-packable' }
	// « Plan IGN » over IGN_PLAN_PACK_TILE_LIMIT: nothing to download.
	| { kind: 'too-large'; styleId: MapStyleId }
	| { kind: 'no-perimeter' }

export interface OfflinePackSnapshot {
	metadata: OfflinePackMetadata
	status: {
		state: 'inactive' | 'active' | 'complete'
		percentage: number
		completedTileSize: number
		completedResourceSize: number
	} | null
}

export interface OfflineMapCardInput {
	// False until the native module said whether a pack exists.
	loaded: boolean
	pack: OfflinePackSnapshot | null
	error: string | null
	perimeter: OperationPerimeter | null
	selectedStyleId: MapStyleId
	selectedPackable: boolean
}

// A pack from an older version has no `mapStyleId`: it packed "streets", the only
// basemap the code could pack then.
export function packStyleId(metadata: OfflinePackMetadata): MapStyleId {
	return metadata.mapStyleId ?? 'streets'
}

function perimeterChanged(metadata: OfflinePackMetadata, perimeter: OperationPerimeter): boolean {
	return (
		metadata.west !== perimeter.west ||
		metadata.south !== perimeter.south ||
		metadata.east !== perimeter.east ||
		metadata.north !== perimeter.north
	)
}

function withoutPack(input: OfflineMapCardInput): OfflineMapCardState {
	// `createPack` itself failed: nothing was written, retrying starts over.
	const styleId = input.selectedStyleId
	if (input.error) return { kind: 'interrupted', styleId, percent: null }
	if (!input.perimeter) return { kind: 'no-perimeter' }
	if (!input.selectedPackable) return { kind: 'not-packable' }
	if (exceedsPackLimit(styleId, input.perimeter)) return { kind: 'too-large', styleId }
	return {
		kind: 'to-download',
		styleId,
		large: exceedsWarnThreshold(estimateTileCount(input.perimeter)),
	}
}

// The pack keeps its own basemap: choosing another one does not make it stale.
// Offline, the map shows the pack's basemap instead.
export function offlineMapCardState(input: OfflineMapCardInput): OfflineMapCardState {
	if (!input.loaded) return { kind: 'loading' }
	const { pack } = input
	if (!pack) return withoutPack(input)
	if (!pack.status) return { kind: 'loading' }
	const { status, metadata } = pack
	const styleId = packStyleId(metadata)
	const percent = Math.round(status.percentage)
	if (input.error) return { kind: 'interrupted', styleId, percent }
	if (status.state === 'active') {
		return { kind: 'downloading', styleId, percent, sizeBytes: status.completedResourceSize }
	}
	// Paused or cut off before the end.
	if (status.state !== 'complete') return { kind: 'interrupted', styleId, percent }
	if (!input.perimeter || perimeterChanged(metadata, input.perimeter)) {
		const change = perimeterChange(metadata, input.perimeter, styleId)
		return { kind: 'perimeter-changed', styleId, change }
	}
	return {
		kind: 'ready',
		styleId,
		sizeBytes: status.completedResourceSize,
		downloadedAt: metadata.downloadedAt,
	}
}
