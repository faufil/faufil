import type { OperationPerimeter } from '@faufil/domain'

import { exceedsPackLimit } from './ign-plan-offline'
import type { MapStyleId } from './map-styles'
import type { OfflinePackMetadata } from './offline-map-pack'
import { type Bounds, uncoveredParts } from './offline-zone-geometry'

// How a pack differs from the Périmètre since it was downloaded. `grown`: part of
// the Périmètre is outside the pack; `shrunk`: the pack still covers it all. Both update.
// `removed` (nothing left to download) and `too-large` (past the pack's
// basemap limit) only delete.
export type PerimeterChange = 'grown' | 'shrunk' | 'removed' | 'too-large'

export function isUpdatable(change: PerimeterChange): boolean {
	return change === 'grown' || change === 'shrunk'
}

/** The rectangle a pack covers, from its metadata. */
export function packBounds(metadata: OfflinePackMetadata): Bounds {
	const { west, south, east, north } = metadata
	return { west, south, east, north }
}

export function perimeterChange(
	metadata: OfflinePackMetadata,
	perimeter: OperationPerimeter | null,
	packStyleId: MapStyleId,
): PerimeterChange {
	if (!perimeter) return 'removed'
	// Updating downloads the pack's own basemap again, so its limit applies.
	if (exceedsPackLimit(packStyleId, perimeter)) return 'too-large'
	return uncoveredParts(perimeter, packBounds(metadata)).length > 0 ? 'grown' : 'shrunk'
}
